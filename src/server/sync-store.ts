import type { DatabaseSync } from "node:sqlite";
import {
  canonical,
  cleanRecord,
  type SyncedRecord,
  type SyncKind,
  type SyncRequest,
  type SyncResponse,
} from "@/lib/sync-records";

const PAGE = 2000;
/** Far beyond any real history, so one account can't fill the disk. */
const MAX_RECORDS = 200_000;

interface Row {
  kind: SyncKind;
  key: string;
  data: string | null;
  rev: number;
}

export function createSyncTables(db: DatabaseSync): void {
  // Deleted records stay as empty rows, so other devices learn about the deletion.
  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_records (
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      key TEXT NOT NULL,
      data TEXT,
      rev INTEGER NOT NULL,
      PRIMARY KEY (user_id, kind, key)
    ) WITHOUT ROWID;
    CREATE UNIQUE INDEX IF NOT EXISTS sync_records_rev ON sync_records (user_id, rev);
  `);
}

/**
 * Stores one device's changes and returns what other devices changed since it last asked.
 * Every write gets the next revision number for that user.
 */
export function syncRecords(
  db: DatabaseSync,
  userId: string,
  { cursor, changes }: Pick<SyncRequest, "cursor" | "changes">,
): SyncResponse {
  db.exec("BEGIN IMMEDIATE");
  try {
    const response = run(db, userId, cursor, changes);
    db.exec("COMMIT");
    return response;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function run(db: DatabaseSync, userId: string, cursor: number, changes: SyncRequest["changes"]): SyncResponse {
  const totals = db
    .prepare("SELECT COALESCE(MAX(rev), 0) AS rev, COUNT(*) AS count FROM sync_records WHERE user_id = ?")
    .get(userId) as { rev: number; count: number };
  if (cursor > totals.rev) return { cursor: 0, more: true, reset: true, accepted: [], rejected: [], records: [] };

  const find = db.prepare("SELECT data, rev FROM sync_records WHERE user_id = ? AND kind = ? AND key = ?");
  const write = db.prepare(`
    INSERT INTO sync_records (user_id, kind, key, data, rev) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (user_id, kind, key) DO UPDATE SET data = excluded.data, rev = excluded.rev
  `);

  let { rev, count } = totals;
  const accepted: SyncResponse["accepted"] = [];
  const rejected: SyncResponse["rejected"] = [];
  for (const { kind, key, data, base } of changes) {
    const record = data && cleanRecord(kind, key, data);
    const current = find.get(userId, kind, key) as Pick<Row, "data" | "rev"> | undefined;
    if ((data && !record) || (!current && count >= MAX_RECORDS)) {
      rejected.push({ kind, key });
      continue;
    }
    // Another device changed this first. An edit wins over a deletion, so leave it for the pull below.
    if (!record && current && current.rev > base && current.data !== null) continue;

    const text = record && canonical(record);
    if ((current?.data ?? null) === text) {
      accepted.push({ kind, key, rev: current?.rev ?? 0 });
      continue;
    }
    write.run(userId, kind, key, text, ++rev);
    if (!current) count++;
    accepted.push({ kind, key, rev });
  }

  // A device starting from nothing has no use for old deletions.
  const rows = db
    .prepare(
      `SELECT kind, key, data, rev FROM sync_records
       WHERE user_id = ? AND rev > ? AND (data IS NOT NULL OR ? > 0) ORDER BY rev LIMIT ?`,
    )
    .all(userId, cursor, cursor, PAGE + 1) as unknown as Row[];
  const page = rows.slice(0, PAGE);
  const more = rows.length > PAGE;
  const own = new Set(accepted.map((a) => `${a.kind}/${a.key}/${a.rev}`));
  return {
    cursor: more ? page[page.length - 1].rev : rev,
    more,
    accepted,
    rejected,
    records: page
      .filter((r) => !own.has(`${r.kind}/${r.key}/${r.rev}`))
      .map((r): SyncedRecord => ({ kind: r.kind, key: r.key, data: r.data && JSON.parse(r.data), rev: r.rev })),
  };
}

export function deleteSyncRecords(db: DatabaseSync, userId: string): void {
  db.prepare("DELETE FROM sync_records WHERE user_id = ?").run(userId);
}
