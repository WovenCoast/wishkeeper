import { msToWall, wallToMs } from "./time";
import type { BannerType, Item, Rarity, Wish } from "./types";

const SECOND = 1000;
// Only differences between times matter here, so the offset can be anything.
const toMs = (time: string) => wallToMs(time, 0);
const toTime = (ms: number) => msToWall(ms, 0);

/**
 * One pull in a typed-in history. Duds, meaning 3★s, are stored in blocks, so several share a record. Duds that
 * were only assumed from a typed-in pity have no record at all.
 */
export type Slot = { entry: Wish; block?: undefined } | { entry?: undefined; block?: Wish };

export interface Changes {
  save: Wish[];
  remove: Wish[];
}

/** Makes the record for a new block of duds. The time and count are filled in afterwards. */
export type CreateDuds = () => Wish;

/** Lays a pool's records out pull by pull, oldest first. `implied` counts assumed duds by entry id. */
export function toSlots(wishes: Wish[], implied: Map<string, number>): Slot[] {
  return wishes.flatMap((wish): Slot[] => {
    if (wish.untracked) return Array.from({ length: wish.untracked }, () => ({ block: wish }));
    const assumed: Slot[] = Array.from({ length: implied.get(wish.id) ?? 0 }, () => ({}));
    return [...assumed, { entry: wish }];
  });
}

/** Pulls it took to reach each entry since the last one at least as rare. */
function countPities(slots: Slot[]): Map<string, number> {
  const pities = new Map<string, number>();
  let since5 = 0;
  let since4 = 0;
  for (const { entry } of slots) {
    since5++;
    since4++;
    if (!entry) continue;
    pities.set(entry.id, entry.rarity === 5 ? since5 : since4);
    if (entry.rarity === 5) since5 = 0;
    else since4 = 0;
  }
  return pities;
}

/** Turns slots back into records, joining neighbouring duds and splitting blocks an entry landed in. */
function toRecords(slots: Slot[], create: CreateDuds): Wish[] {
  const records: Wish[] = [];
  const used = new Set<string>();
  let open: { block?: Wish; record: Wish } | undefined;
  slots.forEach((slot, i) => {
    if (slot.entry) {
      records.push(slot.entry);
      open = undefined;
      return;
    }
    if (open && open.block === slot.block) {
      open.record.untracked!++;
      return;
    }
    // New blocks start out level with a neighbour, and get their own second when times are settled.
    const near = slot.block ?? slots.slice(i).find((s) => s.entry)?.entry ?? records.at(-1);
    const record =
      slot.block && !used.has(slot.block.id)
        ? { ...slot.block, untracked: 1 }
        : { ...create(), type: near!.type, time: near!.time, untracked: 1 };
    used.add(record.id);
    records.push(record);
    open = { block: slot.block, record };
  });
  return records;
}

/**
 * Compares two layouts of the same history and returns the records to change. Times only move as
 * far as the new order needs, starting from the anchor. Typed-in pities keep up with the new counts.
 */
function rebuild(
  wishes: Wish[],
  before: Slot[],
  after: Slot[],
  anchorId: string | undefined,
  create: CreateDuds,
  fits?: (time: string) => boolean,
): Changes {
  const records = toRecords(after, create);
  const times = records.map((w) => toMs(w.time));
  const anchor = Math.max(0, records.findIndex((w) => w.id === anchorId));

  if (fits) {
    const original = times[anchor];
    const options: number[] = [];
    if (anchor > 0) options.push(times[anchor - 1] + SECOND);
    if (anchor < times.length - 1) options.push(times[anchor + 1] - SECOND);
    options.sort(
      (a, b) =>
        Number(fits(toTime(b))) - Number(fits(toTime(a))) || Math.abs(a - original) - Math.abs(b - original),
    );
    times[anchor] = options[0] ?? original;
  }
  for (let i = anchor + 1; i < times.length; i++) times[i] = Math.max(times[i], times[i - 1] + SECOND);
  for (let i = anchor - 1; i >= 0; i--) times[i] = Math.min(times[i], times[i + 1] - SECOND);

  const oldPities = countPities(before);
  const newPities = countPities(after);
  const old = new Map(wishes.map((w) => [w.id, w]));
  const save = records.flatMap((w, i) => {
    const pity = w.pity && Math.max(1, w.pity + newPities.get(w.id)! - (oldPities.get(w.id) ?? 0));
    const next = { ...w, time: toTime(times[i]), pity };
    const was = old.get(w.id);
    const same =
      was &&
      was.time === next.time &&
      was.untracked === next.untracked &&
      was.pity === next.pity &&
      was.undated === next.undated;
    return same ? [] : [next];
  });
  const kept = new Set(records.map((w) => w.id));
  return { save, remove: wishes.filter((w) => !kept.has(w.id)) };
}

/**
 * Drags an entry to another place in the list of pulls, counted oldest first. It gets a time one
 * second from a neighbour. When both sides suit it equally according to `fits`, the one closer to
 * its original time wins.
 */
export function moveEntry(
  wishes: Wish[],
  implied: Map<string, number>,
  id: string,
  to: number,
  create: CreateDuds,
  fits: (time: string) => boolean = () => true,
): Changes {
  const before = toSlots(wishes, implied);
  const from = before.findIndex((s) => s.entry?.id === id);
  if (from < 0 || from === to) return { save: [], remove: [] };
  const after = before.toSpliced(from, 1).toSpliced(to, 0, before[from]);
  return rebuild(wishes, before, after, id, create, fits);
}

/** Gives an entry an exact time. Its duds stay beside it unless that takes it past another entry. */
export function retimeEntry(
  wishes: Wish[],
  implied: Map<string, number>,
  id: string,
  time: string,
  create: CreateDuds,
): Changes {
  const before = toSlots(wishes, implied);
  const from = before.findIndex((s) => s.entry?.id === id);
  const moved = before[from]?.entry;
  if (!moved || (moved.time === time && !moved.undated)) return { save: [], remove: [] };

  const others = before.toSpliced(from, 1);
  const older = others.slice(0, from).findLast((s) => s.entry)?.entry;
  const newer = others.slice(from).find((s) => s.entry)?.entry;
  const staysPut = (!older || older.time < time) && (!newer || time < newer.time);
  const to = staysPut
    ? from
    : others.findLastIndex((s) => {
        const at = (s.entry ?? s.block)?.time;
        return at !== undefined && at <= time;
      }) + 1;
  return rebuild(wishes, before, others.toSpliced(to, 0, { entry: { ...moved, time, undated: undefined } }), id, create);
}

/**
 * Sets how many duds come right before an entry, or after the newest entry when `beforeId` is
 * undefined. Duds are added to and taken from the newest end.
 */
export function setDuds(
  wishes: Wish[],
  implied: Map<string, number>,
  beforeId: string | undefined,
  count: number,
  create: CreateDuds,
): Changes {
  const before = toSlots(wishes, implied);
  const end = beforeId === undefined ? before.length : before.findIndex((s) => s.entry?.id === beforeId);
  const start = before.slice(0, end).findLastIndex((s) => s.entry) + 1;
  const current = before.slice(start, end);
  const last = current.at(-1);
  const extra: Slot[] = Array.from({ length: Math.max(0, count - current.length) }, () => last ?? {});
  const after = before.toSpliced(start, current.length, ...current.slice(0, count), ...extra);
  return rebuild(wishes, before, after, beforeId ?? before[start - 1]?.entry?.id, create);
}

/**
 * Turns the ten results of a ten-pull into entries. Results are listed newest first, like the wish
 * history, with null for a dud. The last pull gets the time given, and the rest lead up to it.
 */
export function tenPull(
  results: (Item | null)[],
  { uid, type, time, after }: { uid: string; type: BannerType; time: string; after?: string },
  newId: () => string,
): Wish[] {
  const wishes: Wish[] = [];
  const base = { uid, type, source: "manual" as const, time };
  for (const item of results.toReversed()) {
    const last = wishes.at(-1);
    if (item) {
      const { id, name, kind, rarity } = item;
      wishes.push({ ...base, id: newId(), itemId: id, name, kind, rarity: rarity as Rarity });
    } else if (last?.untracked) {
      last.untracked++;
    } else {
      wishes.push({ ...base, id: newId(), itemId: "", name: "", kind: "weapon", rarity: 3, untracked: 1 });
    }
  }
  // Anything already typed in at this moment came first.
  const start = Math.max(toMs(time) - (wishes.length - 1) * SECOND, after ? toMs(after) + SECOND : -Infinity);
  return wishes.map((w, i) => ({ ...w, time: toTime(start + i * SECOND) }));
}

/**
 * Adds duds as the newest pulls of a pool, given its records oldest first. They join the run that's
 * already there, or start one right after the newest record.
 */
export function addDuds(wishes: Wish[], count: number, now: string, create: CreateDuds): Wish {
  const latest = wishes.at(-1);
  if (latest?.untracked) return { ...latest, untracked: latest.untracked + count };
  return { ...create(), time: latest ? toTime(toMs(latest.time) + SECOND) : now, untracked: count };
}

/** Gives a new entry the first free second after any others typed in for the same minute. */
export function timeInMinute(minute: string, entries: Wish[]): string {
  const taken = entries.map((w) => w.time).filter((t) => t.startsWith(minute));
  if (taken.length === 0) return `${minute}:00`;
  return toTime(Math.max(...taken.map(toMs)) + SECOND);
}

/**
 * Picks a timestamp inside `[start, end]` for a manual entry whose date was left blank.
 * Places it after any existing entries in the same window so additions stay in order,
 * otherwise starts at `anchor` (leaving room before it for 3★s inside the banner).
 */
export function undatedTime(anchor: string, start: string, end: string, entries: Wish[]): string {
  const startMs = toMs(start);
  const endMs = toMs(end);
  const existing = entries.map((w) => toMs(w.time)).filter((ms) => ms >= startMs && ms <= endMs);
  if (existing.length === 0) return toTime(Math.min(toMs(anchor), endMs));
  return toTime(Math.min(Math.max(...existing) + SECOND, endMs));
}
