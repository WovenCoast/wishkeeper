import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createSyncTables } from "./sync-store";

// Kept on the global so hot reloads in development reuse the open files.
const open = ((globalThis as { wishkeeperDatabases?: Map<string, DatabaseSync> }).wishkeeperDatabases ??= new Map());

/** Opened on first use, so a site without sync never creates the files. */
function openDatabase(name: string, prepare?: (db: DatabaseSync) => void): DatabaseSync {
  const existing = open.get(name);
  if (existing) return existing;
  const folder = process.env.DATABASE_DIR || "data";
  mkdirSync(/* turbopackIgnore: true */ folder, { recursive: true });
  const db = new DatabaseSync(join(/* turbopackIgnore: true */ folder, name));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;");
  prepare?.(db);
  open.set(name, db);
  return db;
}

/*
 * Two files, because the sign-in library keeps transactions open while it waits for things like
 * password hashing. A sync landing in the middle of one on the same connection would fail.
 */
export const getAuthDatabase = () => openDatabase("auth.db");
export const getSyncDatabase = () => openDatabase("sync.db", createSyncTables);
