import { bannersAt, findItem, type CatalogIndex } from "./catalog";
import { getPool, poolOf, POOLS } from "./pools";
import { wallToMs } from "./time";
import type { Account, Banner, FiveStarResult, Item, Pool, Wish } from "./types";

/** "unknown": the pull was featured, but we can't tell whether it was a win or a guarantee. */
export type Outcome = FiveStarResult | "unknown" | "none";

export interface Pull {
  wish: Wish;
  item?: Item;
  name: string;
  /** Undefined when missing pulls make the count meaningless. */
  pity?: number;
  /** True when pulls before the recorded history may be missing, so pity is a minimum. */
  atLeast: boolean;
  /** Current 5★ pity counter at this pull (matches `pity` for a 5★). */
  pity5: number;
  /** True when earlier pulls may be missing from the 5★ count. */
  atLeast5: boolean;
  /** Pulls assumed to come right before this one, to add up to the pity typed in for it. */
  implied: number;
  outcome: Outcome;
}

export interface PoolStats {
  pool: Pool;
  total: number;
  fives: Pull[];
  fours: Pull[];
  pity: number;
  /** Rarity of each pull since the last 5★, oldest first. Null where nothing was recorded. */
  run: (3 | 4 | null)[];
  pity4?: number;
  /** Undefined until a 5★ or a starting point settles it. */
  guaranteed?: boolean;
  won: number;
  lost: number;
  winRate?: number;
  averagePity?: number;
  averageFeaturedPity?: number;
  averagePity4?: number;
  longestWinStreak: number;
  longestLossStreak: number;
  /** Active consecutive 50/50 losses (ignoring guarantees), useful for Capturing Radiance. */
  currentLossStreak: number;
  /** Pulls since the last 5★ character / weapon in this pool. */
  sinceCharacter5: number;
  sinceWeapon5: number;
}

export type AccountStats = Record<Pool, PoolStats>;

function compareIds(a: string, b: string): number {
  const numericA = /^\d+$/.test(a);
  const numericB = /^\d+$/.test(b);
  // Manual entries sort after game records from the same second.
  if (numericA !== numericB) return numericA ? -1 : 1;
  // Record ids overflow Number, so compare them as strings of digits.
  if (numericA && a.length !== b.length) return a.length - b.length;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortWishes(wishes: Wish[]): Wish[] {
  return [...wishes].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : compareIds(a.id, b.id)));
}

function mean(values: number[]): number | undefined {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}

/** Pity values that are complete counts rather than minimums. */
export function exactPities(pulls: Pull[]): number[] {
  return pulls.flatMap((p) => (!p.atLeast && p.pity !== undefined ? [p.pity] : []));
}

function isFeatured(wish: Wish, item: Item | undefined, banners: Banner[], index: CatalogIndex, tz: number): boolean {
  // An item too new for the catalogue can only be a featured one.
  if (!item) return true;
  const active = bannersAt(banners, wallToMs(wish.time, tz), tz);
  if (active.length > 0) return active.some((b) => b.five.includes(item.id));
  // The banner list has a gap here, so judge by the item alone.
  if (poolOf(wish.type) === "character") return index.isLimited(item);
  return banners.some((b) => b.five.includes(item.id));
}

function computePool(pool: Pool, wishes: Wish[], account: Account, index: CatalogIndex, tz: number): PoolStats {
  const start = account.start?.[pool];
  const hasRoll = getPool(pool).roll !== undefined;
  const banners = index.catalog.banners.filter((b) => poolOf(b.type) === pool);

  let total = 0;
  let pity = start?.pity ?? 0;
  let run: PoolStats["run"] = Array(pity).fill(null);
  let pity4: number | undefined = 0;
  let guaranteed = start?.guaranteed;
  let startKnown = start !== undefined;
  let start4Known = false;
  let sinceCharacter5 = 0;
  let sinceWeapon5 = 0;
  const fives: Pull[] = [];
  const fours: Pull[] = [];

  /** Counts 3★ pulls, unless there are so many that a 4★ must be missing among them. */
  const addDuds = (count: number) => {
    const known = pity4 !== undefined && pity4 + count <= 10;
    run.push(...Array(count).fill(known ? 3 : null));
    pity4 = known ? pity4! + count : undefined;
  };

  for (const wish of wishes) {
    if (wish.untracked) {
      total += wish.untracked;
      pity += wish.untracked;
      sinceCharacter5 += wish.untracked;
      sinceWeapon5 += wish.untracked;
      addDuds(wish.untracked);
      continue;
    }

    total++;
    pity++;
    sinceCharacter5++;
    sinceWeapon5++;
    if (pity4 !== undefined) pity4++;
    if (wish.rarity === 3) {
      run.push(3);
      continue;
    }

    const item = findItem(index, wish.itemId, wish.name);
    const name = item?.name ?? wish.name;

    if (wish.rarity === 4) {
      let implied = 0;
      if (wish.pity !== undefined) {
        // When pity4 is unknown, the missing pulls are already in the 5★ count.
        implied = pity4 === undefined ? 0 : Math.max(0, wish.pity - pity4);
        total += implied;
        pity += implied;
        sinceCharacter5 += implied;
        sinceWeapon5 += implied;
        run.push(...Array(implied).fill(3));
        pity4 = Math.max(wish.pity, pity4 ?? 0);
      }
      run.push(4);
      fours.push({
        wish,
        item,
        name,
        pity: pity4,
        atLeast: !start4Known && wish.pity === undefined,
        pity5: pity,
        atLeast5: !startKnown,
        implied,
        outcome: "none",
      });
      pity4 = 0;
      start4Known = true;
      continue;
    }

    const implied = Math.max(0, (wish.pity ?? 0) - pity);
    total += implied;
    pity += implied;
    sinceCharacter5 += implied;
    sinceWeapon5 += implied;
    if (implied > 0) addDuds(implied);

    let outcome: Outcome = "none";
    if (hasRoll) {
      if (wish.result) outcome = wish.result;
      else if (!isFeatured(wish, item, banners, index, tz)) outcome = "lost";
      else if (guaranteed === undefined) outcome = "unknown";
      else outcome = guaranteed ? "guaranteed" : "won";
      guaranteed = outcome === "lost";
    }

    const atLeast = !startKnown && wish.pity === undefined;
    fives.push({ wish, item, name, pity, atLeast, pity5: pity, atLeast5: atLeast, implied, outcome });
    pity = 0;
    run = [];
    startKnown = true;
    const kind = item?.kind ?? wish.kind;
    if (kind === "character") sinceCharacter5 = 0;
    else sinceWeapon5 = 0;
  }

  let won = 0;
  let lost = 0;
  let streak = 0;
  let longestWinStreak = 0;
  let longestLossStreak = 0;
  let currentLossStreak = 0;
  const featuredCosts: number[] = [];
  let cycleKnown = start !== undefined;
  let cycle = 0;
  for (const pull of fives) {
    const { outcome } = pull;
    if (outcome === "won") {
      won++;
      streak = streak > 0 ? streak + 1 : 1;
      longestWinStreak = Math.max(longestWinStreak, streak);
      currentLossStreak = 0;
    } else if (outcome === "lost") {
      lost++;
      streak = streak < 0 ? streak - 1 : -1;
      longestLossStreak = Math.max(longestLossStreak, -streak);
      currentLossStreak++;
    } else if (outcome === "unknown") {
      currentLossStreak = 0;
    }

    if (hasRoll) {
      const exact = !pull.atLeast && pull.pity !== undefined;
      if (outcome === "lost") {
        if (cycleKnown && exact) cycle += pull.pity!;
        else cycleKnown = false;
      } else if (outcome === "won" || outcome === "guaranteed") {
        if (cycleKnown && exact) featuredCosts.push(cycle + pull.pity!);
        cycle = 0;
        cycleKnown = true;
      } else if (outcome === "unknown") {
        cycle = 0;
        cycleKnown = true;
      }
    }
  }

  return {
    pool,
    total,
    fives,
    fours,
    pity,
    run,
    pity4,
    guaranteed: hasRoll ? guaranteed : undefined,
    won,
    lost,
    winRate: won + lost > 0 ? won / (won + lost) : undefined,
    averagePity: mean(exactPities(fives)),
    averageFeaturedPity: mean(featuredCosts),
    averagePity4: mean(exactPities(fours)),
    longestWinStreak,
    longestLossStreak,
    currentLossStreak,
    sinceCharacter5,
    sinceWeapon5,
  };
}

export function computeStats(wishes: Wish[], account: Account, index: CatalogIndex, tz: number): AccountStats {
  const grouped = new Map<Pool, Wish[]>(POOLS.map((p) => [p.id, []]));
  for (const wish of sortWishes(wishes)) grouped.get(poolOf(wish.type))!.push(wish);
  return Object.fromEntries(
    POOLS.map((p) => [p.id, computePool(p.id, grouped.get(p.id)!, account, index, tz)]),
  ) as AccountStats;
}

export interface ItemSummary {
  name: string;
  item?: Item;
  rarity: number;
  pulls: Pull[];
  averagePity?: number;
  won: number;
  lost: number;
  guaranteed: number;
}

/** Groups 4★ and 5★ pulls from every pool by item, most copies first. */
export function summariseItems(stats: AccountStats): ItemSummary[] {
  const groups = new Map<string, Pull[]>();
  for (const pool of Object.values(stats)) {
    for (const pull of [...pool.fives, ...pool.fours]) {
      const group = groups.get(pull.name);
      if (group) group.push(pull);
      else groups.set(pull.name, [pull]);
    }
  }
  return [...groups.values()]
    .map((pulls) => {
      const count = (outcome: Outcome) => pulls.filter((p) => p.outcome === outcome).length;
      return {
        name: pulls[0].name,
        item: pulls[0].item,
        rarity: pulls[0].wish.rarity,
        pulls: pulls.sort((a, b) => (a.wish.time < b.wish.time ? -1 : 1)),
        averagePity: mean(exactPities(pulls)),
        won: count("won"),
        lost: count("lost"),
        guaranteed: count("guaranteed"),
      };
    })
    .sort((a, b) => b.rarity - a.rarity || b.pulls.length - a.pulls.length || a.name.localeCompare(b.name));
}
