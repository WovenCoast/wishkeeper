import { isBannerType, POOLS } from "./pools";
import { SERVERS } from "./servers";
import type { Account, Pool, StartingPoint, Wish } from "./types";

/** What gets synced. Profiles, the item catalogue and the active account stay on each device. */
export type SyncKind = "account" | "wish";

export interface SyncChange {
  kind: SyncKind;
  key: string;
  /** Null for a deletion. */
  data: Account | Wish | null;
  /** The revision this device last saw, or 0 if it never saw one. */
  base: number;
}

export interface SyncRequest {
  /** Whose history this browser holds. The server refuses if someone else is signed in by now. */
  owner: string;
  /** The newest revision this device has seen. */
  cursor: number;
  changes: SyncChange[];
}

export interface SyncedRecord {
  kind: SyncKind;
  key: string;
  data: Account | Wish | null;
  rev: number;
}

export interface SyncResponse {
  cursor: number;
  /** More records are waiting than fit in one response. */
  more: boolean;
  /** The server has forgotten this device's position, for example after restoring a backup. */
  reset?: boolean;
  /** Revisions given to this request's changes. */
  accepted: { kind: SyncKind; key: string; rev: number }[];
  /** Changes the server can't store. */
  rejected: { kind: SyncKind; key: string }[];
  /** Changes from other devices. */
  records: SyncedRecord[];
}

export const MAX_CHANGES = 500;

export const wishKey = (wish: Pick<Wish, "uid" | "id">) => `${wish.uid}|${wish.id}`;

const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const isWhole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const isUid = (value: unknown): value is string => typeof value === "string" && /^\d{9,10}$/.test(value);

function cleanWish(data: Record<string, unknown>): Wish | null {
  const { uid, id, type, itemId, name, kind, rarity, time, source, pity, result, untracked, undated } = data;
  if (!isUid(uid) || !isText(id, 64) || !id || !isBannerType(type) || !isText(itemId, 32) || !isText(name, 120))
    return null;
  if (kind !== "character" && kind !== "weapon") return null;
  if (rarity !== 3 && rarity !== 4 && rarity !== 5) return null;
  if (typeof time !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(time)) return null;
  if (source !== "link" && source !== "file" && source !== "manual") return null;
  if (
    result !== undefined &&
    result !== "won" &&
    result !== "lost" &&
    result !== "guaranteed" &&
    result !== "radiance"
  )
    return null;
  if (pity !== undefined && !isWhole(pity, 1, 10_000)) return null;
  if (untracked !== undefined && !isWhole(untracked, 1, 10_000)) return null;
  if (undated !== undefined && undated !== true) return null;
  return { uid, id, type, itemId, name, kind, rarity, time, source, pity, result, untracked, undated };
}

function cleanAccount(data: Record<string, unknown>): Account | null {
  const { uid, nickname, createdAt, lastImportAt, background } = data;
  const server = SERVERS.find((s) => s.id === data.server)?.id;
  if (!isUid(uid) || !server || !isText(nickname, 80) || !Number.isFinite(createdAt)) return null;
  if (lastImportAt !== undefined && !Number.isFinite(lastImportAt)) return null;
  if (background !== undefined && (!isText(background, 100) || !/^\w+$/.test(background))) return null;

  let start: Partial<Record<Pool, StartingPoint>> | undefined;
  if (data.start !== undefined) {
    if (typeof data.start !== "object" || data.start === null) return null;
    start = {};
    for (const { id } of POOLS) {
      const point = (data.start as Record<string, StartingPoint | undefined>)[id];
      if (!point) continue;
      if (!isWhole(point.pity, 0, 100) || typeof point.guaranteed !== "boolean") return null;
      start[id] = { pity: point.pity, guaranteed: point.guaranteed };
    }
  }
  return {
    uid,
    server,
    nickname,
    createdAt: createdAt as number,
    lastImportAt: lastImportAt as number | undefined,
    start,
    background: background as string | undefined,
  };
}

/** Keeps only the known fields of a record from outside, or returns null if it isn't a valid one. */
export function cleanRecord(kind: SyncKind, key: string, data: unknown): Account | Wish | null {
  if (typeof data !== "object" || data === null) return null;
  if (kind === "account") {
    const account = cleanAccount(data as Record<string, unknown>);
    return account?.uid === key ? account : null;
  }
  const wish = cleanWish(data as Record<string, unknown>);
  return wish && wishKey(wish) === key ? wish : null;
}

/** Writes a record the same way every time, whatever order its fields were set in. */
export function canonical(value: unknown): string {
  if (typeof value !== "object" || value === null) return JSON.stringify(value) ?? "null";
  const fields = Object.entries(value)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`);
  return `{${fields.join(",")}}`;
}
