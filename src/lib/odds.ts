import { getPool } from "./pools";
import type { Pool } from "./types";

/**
 * Chance of a 5★ on the nth pull since the last one. HoYoverse publishes only the base rate, the
 * hard pity and the average. The climb in between is the community's measured fit to those.
 */
function rateAt(pull: number, pool: Pool): number {
  if (pull >= getPool(pool).hardPity) return 1;
  if (pool === "weapon") {
    if (pull < 63) return 0.007;
    if (pull < 74) return 0.007 + (pull - 62) * 0.07;
    return Math.min(1, 0.777 + (pull - 73) * 0.035);
  }
  return pull < 74 ? 0.006 : Math.min(1, 0.006 + (pull - 73) * 0.06);
}

/** Chance of at least one 5★ in the next `pulls` pulls. */
export function chanceWithin(pulls: number, pity: number, pool: Pool): number {
  let miss = 1;
  for (let i = 1; i <= pulls; i++) miss *= 1 - rateAt(pity + i, pool);
  return 1 - miss;
}

/** Expected pulls remaining until the next 5★, given the current pity. */
export function expectedRemaining(pity: number, pool: Pool): number {
  const hard = getPool(pool).hardPity;
  if (pity >= hard) return 1;
  let alive = 1;
  let expected = 0;
  for (let k = 1; pity + k <= hard; k++) {
    const p = rateAt(pity + k, pool);
    expected += k * alive * p;
    alive *= 1 - p;
  }
  return expected;
}

/** Chance of getting at least one featured 5★ within `pulls` pulls. */
export function featuredChanceWithin(
  pulls: number,
  pity: number,
  guaranteed: boolean,
  pool: Pool,
  options?: { radiance?: number; fatePoints?: number },
): number {
  if (pulls <= 0) return 0;
  if (guaranteed) return chanceWithin(pulls, pity, pool);
  if (pool === "character" && (options?.radiance ?? 0) >= 3) return chanceWithin(pulls, pity, pool);
  if (pool === "weapon" && (options?.fatePoints ?? 0) >= 1) return chanceWithin(pulls, pity, pool);
  const win = pool === "weapon" ? 0.75 : pool === "character" && options?.radiance === 2 ? 0.55 : 0.5;
  const fromZero = [0];
  let miss = 1;
  for (let i = 1; i <= pulls; i++) {
    miss *= 1 - rateAt(i, pool);
    fromZero.push(1 - miss);
  }
  const hard = getPool(pool).hardPity;
  let alive = 1;
  let total = 0;
  for (let k = 1; k <= pulls && pity + k <= hard; k++) {
    const p = rateAt(pity + k, pool);
    total += alive * p * (win + (1 - win) * fromZero[pulls - k]);
    alive *= 1 - p;
  }
  return Math.min(1, total);
}

/**
 * Chance of getting your charted 5★ weapon on the current Weapon Event Wish within `pulls` pulls.
 * Accounts for 75/25 featured odds (37.5% for the chosen weapon, 50% if guaranteed featured) and
 * Epitomized Path Fate Points (1 max since v5.0; 2 max in v2.0–4.8).
 */
export function chosenWeaponChanceWithin(
  pulls: number,
  pity: number,
  guaranteedFeatured: boolean,
  fatePoints = 0,
  maxFatePoints = 1,
): number {
  if (pulls <= 0) return 0;
  if (maxFatePoints > 0 && fatePoints >= maxFatePoints) return chanceWithin(pulls, pity, "weapon");

  const hard = getPool("weapon").hardPity;
  const fromZero = [0];
  let miss = 1;
  for (let i = 1; i <= pulls; i++) {
    miss *= 1 - rateAt(i, "weapon");
    fromZero.push(1 - miss);
  }

  // Exact recursion over remaining Fate Points (depth at most 2).
  const solve = (remPulls: number, curPity: number, guarFeat: boolean, fp: number): number => {
    if (remPulls <= 0) return 0;
    if (maxFatePoints > 0 && fp >= maxFatePoints) return curPity === 0 ? fromZero[remPulls] : chanceWithin(remPulls, curPity, "weapon");
    const winTarget = guarFeat ? 0.5 : 0.375;
    const otherFeatured = guarFeat ? 0.5 : 0.375;
    const offBanner = guarFeat ? 0 : 0.25;
    let alive = 1;
    let total = 0;
    for (let k = 1; k <= remPulls && curPity + k <= hard; k++) {
      const p = rateAt(curPity + k, "weapon");
      const firstHere = alive * p;
      const left = remPulls - k;
      const afterOther = otherFeatured > 0 ? otherFeatured * solve(left, 0, false, fp + 1) : 0;
      const afterOff = offBanner > 0 ? offBanner * solve(left, 0, true, fp + 1) : 0;
      total += firstHere * (winTarget + afterOther + afterOff);
      alive *= 1 - p;
    }
    return Math.min(1, total);
  };

  return solve(pulls, pity, guaranteedFeatured, fatePoints);
}

/** Expected share of 5★s arriving before soft pity. */
export function expectedEarlyRate(pool: Pool): number | undefined {
  const soft = getPool(pool).softPity;
  return soft ? chanceWithin(soft - 1, 0, pool) : undefined;
}

/** Share of players with the same number of rolls who won fewer, counting ties as half. */
export function rollLuckierThan(won: number, lost: number, winRate: number): number {
  const n = won + lost;
  if (n === 0) return 0.5;
  let dist = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array<number>(dist.length + 1).fill(0);
    for (let w = 0; w < dist.length; w++) {
      next[w] += dist[w] * (1 - winRate);
      next[w + 1] += dist[w] * winRate;
    }
    dist = next;
  }
  return dist.reduce((sum, chance, w) => sum + (w < won ? chance : w === won ? chance / 2 : 0), 0);
}

/** Formats a probability in (0, 1) as a compact fraction like "1/167" or "3/4". */
export function chanceFraction(value: number): string | undefined {
  if (value <= 0 || value >= 1) return undefined;
  if (value < 0.1) return `1/${Math.max(2, Math.round(1 / value))}`;
  if (value > 0.999) return ">999/1000";
  if (value > 0.9) {
    const den = Math.max(2, Math.round(1 / (1 - value)));
    return `${den - 1}/${den}`;
  }
  let best = { num: 1, den: 2, err: Infinity };
  for (let den = 2; den <= 20; den++) {
    const num = Math.max(1, Math.min(den - 1, Math.round(value * den)));
    const err = Math.abs(num / den - value);
    if (err <= 0.01) return `${num}/${den}`;
    if (err < best.err) best = { num, den, err };
  }
  return `${best.num}/${best.den}`;
}

/** Chance that a 5★ arrives on exactly pull n. Index 0 is unused. */
export function pityDistribution(pool: Pool): number[] {
  const chances = [0];
  let alive = 1;
  for (let pull = 1; pull <= getPool(pool).hardPity; pull++) {
    chances.push(alive * rateAt(pull, pool));
    alive *= 1 - rateAt(pull, pool);
  }
  return chances;
}

/**
 * Share of players who would need more pulls for the same number of 5★s, counting ties as half.
 * Adds up the exact odds of every possible total.
 */
export function luckierThan(pities: number[], pool: Pool): number {
  const single = pityDistribution(pool);
  let totals = [1];
  for (let n = 0; n < pities.length; n++) {
    const next = new Array<number>(totals.length + single.length - 1).fill(0);
    totals.forEach((chance, total) => {
      if (chance > 0) for (let pull = 1; pull < single.length; pull++) next[total + pull] += chance * single[pull];
    });
    totals = next;
  }
  const mine = pities.reduce((a, b) => a + b, 0);
  return totals.reduce((sum, chance, total) => sum + (total > mine ? chance : total === mine ? chance / 2 : 0), 0);
}
