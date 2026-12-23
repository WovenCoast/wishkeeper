import Dexie, { type EntityTable, type Table } from "dexie";
import type { Ranking } from "./akasha";
import type { PlayerProfile } from "./player";
import { poolOf } from "./pools";
import type { Account, Catalog, Pool, Wish } from "./types";

/** How a record looked when it was last synced, to tell later what changed on this device. */
interface SyncedMark {
  id: string;
  hash: string;
  rev: number;
}

interface Setting {
  /** Syncing browsers also remember whose history this is and the newest revision they've seen. */
  key: "activeUid" | "syncOwner" | "syncCursor";
  value: string;
}

interface CachedCatalog {
  key: "catalog";
  fetchedAt: number;
  catalog: Catalog;
}

export interface CachedProfile {
  uid: string;
  fetchedAt: number;
  profile: PlayerProfile;
  rankings?: { savedAt: number; list: Ranking[] };
}

export const db = new Dexie("wishkeeper") as Dexie & {
  accounts: EntityTable<Account, "uid">;
  wishes: Table<Wish, [string, string]>;
  settings: EntityTable<Setting, "key">;
  cache: EntityTable<CachedCatalog, "key">;
  profiles: EntityTable<CachedProfile, "uid">;
  synced: EntityTable<SyncedMark, "id">;
};

db.version(1).stores({
  accounts: "uid",
  wishes: "[uid+id], uid",
  settings: "key",
  cache: "key",
  profiles: "uid",
});

db.version(2).stores({ synced: "id" });

/** Ids for typed-in entries, which have no record id from HoYoverse. */
export function newManualId(): string {
  return `manual-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function addAccount(account: Account, wishes: Wish[] = []): Promise<void> {
  await db.transaction("rw", db.accounts, db.wishes, db.settings, async () => {
    await db.accounts.add(account);
    await db.wishes.bulkPut(wishes);
    await setActiveAccount(account.uid);
  });
  // Asks the browser not to evict the history when storage runs low.
  void navigator.storage?.persist?.();
}

export function setActiveAccount(uid: string) {
  return db.settings.put({ key: "activeUid", value: uid });
}

export async function deleteAccount(uid: string): Promise<void> {
  await db.transaction("rw", db.accounts, db.wishes, db.settings, db.profiles, async () => {
    await db.wishes.where("uid").equals(uid).delete();
    await db.profiles.delete(uid);
    await db.accounts.delete(uid);
    const next = await db.accounts.toCollection().first();
    if (next) await setActiveAccount(next.uid);
    else await db.settings.delete("activeUid");
  });
}

export interface ImportPlan {
  wishes: Wish[];
  newCount: number;
  /** Manual entries inside the imported date range, which would be counted twice. */
  overlapping: Wish[];
}

export function planImport(incoming: Wish[], existing: Wish[]): ImportPlan {
  const known = new Set(existing.map((w) => w.id));
  const unique = [...new Map(incoming.map((w) => [w.id, w])).values()];

  // Whole days, since hand-entered times are rarely exact.
  const day = (w: Wish) => w.time.slice(0, 10);
  const ranges = new Map<Pool, { from: string; to: string }>();
  for (const w of unique) {
    const range = ranges.get(poolOf(w.type)) ?? { from: day(w), to: day(w) };
    if (day(w) < range.from) range.from = day(w);
    if (day(w) > range.to) range.to = day(w);
    ranges.set(poolOf(w.type), range);
  }

  return {
    wishes: unique,
    newCount: unique.filter((w) => !known.has(w.id)).length,
    overlapping: existing.filter((w) => {
      const range = ranges.get(poolOf(w.type));
      return w.source === "manual" && range !== undefined && day(w) >= range.from && day(w) <= range.to;
    }),
  };
}

export async function saveImport(uid: string, plan: ImportPlan, replaceManual: boolean): Promise<void> {
  await db.transaction("rw", db.wishes, db.accounts, async () => {
    if (replaceManual) await db.wishes.bulkDelete(plan.overlapping.map((w) => [w.uid, w.id]));
    await db.wishes.bulkPut(plan.wishes);
    await db.accounts.update(uid, { lastImportAt: Date.now() });
  });
}

interface Backup {
  app: "wishkeeper";
  version: 1;
  accounts: Account[];
  wishes: Wish[];
}

export async function createBackup(): Promise<Backup> {
  return {
    app: "wishkeeper",
    version: 1,
    accounts: await db.accounts.toArray(),
    wishes: await db.wishes.toArray(),
  };
}

export async function restoreBackup(data: unknown): Promise<Backup> {
  const backup = data as Backup | null;
  if (backup?.app !== "wishkeeper" || !Array.isArray(backup.accounts) || !Array.isArray(backup.wishes)) {
    throw new Error("This isn't a Wishkeeper backup. UIGF files go in Add wishes.");
  }
  await db.transaction("rw", db.accounts, db.wishes, db.settings, async () => {
    await db.accounts.bulkPut(backup.accounts);
    await db.wishes.bulkPut(backup.wishes);
    if (!(await db.settings.get("activeUid")) && backup.accounts[0]) await setActiveAccount(backup.accounts[0].uid);
  });
  return backup;
}
