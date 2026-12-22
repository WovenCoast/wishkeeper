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
