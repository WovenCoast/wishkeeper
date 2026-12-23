import { db } from "./db";
import {
  canonical,
  MAX_CHANGES,
  wishKey,
  type SyncChange,
  type SyncedRecord,
  type SyncKind,
  type SyncRequest,
  type SyncResponse,
} from "./sync-records";
import type { Account, Wish } from "./types";

/** Signed out, or the session ran out. */
export class SignedOutError extends Error {}

type Send = (request: SyncRequest) => Promise<SyncResponse>;

interface LocalRecord {
  kind: SyncKind;
  key: string;
  data: Account | Wish;
  hash: string;
}

const recordId = (kind: SyncKind, key: string) => `${kind}/${key}`;

/** A 53-bit hash (cyrb53). Only used to notice changes, not for security. */
function hashOf(data: Account | Wish): string {
  const text = canonical(data);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Everything on this device that belongs in a synced history. The made-up sample account doesn't. */
async function readLocal(): Promise<Map<string, LocalRecord>> {
  const [accounts, wishes] = await Promise.all([db.accounts.toArray(), db.wishes.toArray()]);
  const samples = new Set(accounts.filter((a) => a.sample).map((a) => a.uid));
  const records = new Map<string, LocalRecord>();
  const add = (kind: SyncKind, key: string, data: Account | Wish) =>
    records.set(recordId(kind, key), { kind, key, data, hash: hashOf(data) });
  for (const account of accounts) if (!account.sample) add("account", account.uid, account);
  for (const wish of wishes) if (!samples.has(wish.uid)) add("wish", wishKey(wish), wish);
  return records;
}

/** What changed here since the last sync, worked out by comparing with how records looked then. */
async function findChanges(local: Map<string, LocalRecord>): Promise<SyncChange[]> {
  const synced = await db.synced.toArray();
  const seen = new Map(synced.map((s) => [s.id, s]));
  const changes: SyncChange[] = [];
  for (const [id, record] of local) {
    const last = seen.get(id);
    if (last?.hash !== record.hash) {
      changes.push({ kind: record.kind, key: record.key, data: record.data, base: last?.rev ?? 0 });
    }
  }
  for (const { id, rev } of synced) {
    if (local.has(id)) continue;
    const slash = id.indexOf("/");
    changes.push({ kind: id.slice(0, slash) as SyncKind, key: id.slice(slash + 1), data: null, base: rev });
  }
  return changes;
}

async function saveResponse(
  owner: string,
  response: SyncResponse,
  sent: Map<string, string | null>,
  local: Map<string, LocalRecord>,
) {
  await db.transaction("rw", [db.accounts, db.wishes, db.profiles, db.synced, db.settings], async () => {
    // Signed out or switched while the request was on its way, so this belongs to someone else.
    if ((await db.settings.get("syncOwner"))?.value !== owner) throw new SignedOutError();
    for (const { kind, key, rev } of response.accepted) {
      const id = recordId(kind, key);
      const hash = sent.get(id);
      if (hash) await db.synced.put({ id, hash, rev });
      else await db.synced.delete(id);
    }
    // Remembered as synced, or the same invalid record would be sent forever.
    for (const { kind, key } of response.rejected) {
      const id = recordId(kind, key);
      const hash = sent.get(id);
      if (hash) await db.synced.put({ id, hash, rev: 0 });
    }
    // Edits made while the request was on its way. They stay, and go out with the next sync.
    const current = response.records.length > 0 ? await readLocal() : local;
    for (const record of response.records) {
      const id = recordId(record.kind, record.key);
      if (current.get(id)?.hash === local.get(id)?.hash) await applyRecord(record);
      if (record.data) await db.synced.put({ id, hash: hashOf(record.data), rev: record.rev });
      else await db.synced.delete(id);
    }
    await db.settings.put({ key: "syncCursor", value: String(response.cursor) });
  });
}

async function applyRecord({ kind, key, data }: SyncedRecord) {
  if (kind === "account") {
    if (data) return db.accounts.put(data as Account);
    await db.profiles.delete(key);
    return db.accounts.delete(key);
  }
  if (data) return db.wishes.put(data as Wish);
  const split = key.indexOf("|");
  return db.wishes.delete([key.slice(0, split), key.slice(split + 1)]);
}

async function sendToServer(request: SyncRequest): Promise<SyncResponse> {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (res.status === 401) throw new SignedOutError();
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.error ?? "The sync server didn't respond. Your wishes are safe here.");
  return body;
}

/** Sends this device's changes and takes in everyone else's, until both sides match. */
export async function syncNow({ pull, send = sendToServer }: { pull: boolean; send?: Send }): Promise<void> {
  const owner = (await db.settings.get("syncOwner"))?.value;
  if (!owner) return;
  let done = false;
  // A first upload takes many rounds. Without that much to do, never finishing would be a bug.
  for (let round = 0; !done && round < 2000; round++) {
    const local = await readLocal();
    const changes = await findChanges(local);
    // Nothing to send, and only here because something was touched, like our own update.
    if (!pull && round === 0 && changes.length === 0) return;

    const batch = changes.slice(0, MAX_CHANGES);
    const cursor = Number((await db.settings.get("syncCursor"))?.value ?? 0);
    const response = await send({ owner, cursor, changes: batch });
    if (response.reset) {
      await forgetPosition();
      continue;
    }
    const sent = new Map(
      batch.map((c) => [recordId(c.kind, c.key), local.get(recordId(c.kind, c.key))?.hash ?? null] as const),
    );
    await saveResponse(owner, response, sent, local);
    done = changes.length <= batch.length && !response.more;
  }
}

/** Starts over from an empty comparison, which merges both sides without deleting anything. */
async function forgetPosition() {
  await db.transaction("rw", db.synced, db.settings, async () => {
    await db.synced.clear();
    await db.settings.put({ key: "syncCursor", value: "0" });
  });
}

export async function countLocal(): Promise<{ accounts: number; wishes: number }> {
  const records = [...(await readLocal()).values()];
  const accounts = records.filter((r) => r.kind === "account").length;
  return { accounts, wishes: records.length - accounts };
}

/** Ties this browser to a signed-in player. Without `keepLocal`, what's already here is removed first. */
export async function connect(userId: string, keepLocal: boolean): Promise<void> {
  if (!keepLocal) await clearLocal();
  await forgetPosition();
  await db.settings.put({ key: "syncOwner", value: userId });
}

/** Stops syncing this browser. The synced copy isn't touched either way. */
export async function disconnect(keepLocal: boolean): Promise<void> {
  // First, so nothing removed below can be mistaken for a deletion to sync.
  await db.settings.bulkDelete(["syncOwner", "syncCursor"]);
  await db.synced.clear();
  if (!keepLocal) await clearLocal();
}

async function clearLocal() {
  await db.transaction("rw", [db.accounts, db.wishes, db.profiles, db.settings], async () => {
    const samples = (await db.accounts.toArray()).filter((a) => a.sample).map((a) => a.uid);
    await db.wishes.where("uid").noneOf(samples).delete();
    await db.profiles.clear();
    await db.accounts.where("uid").noneOf(samples).delete();
    await db.settings.delete("activeUid");
  });
}
