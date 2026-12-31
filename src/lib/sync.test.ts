import { DatabaseSync } from "node:sqlite";
import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSyncTables, deleteSyncRecords, syncRecords } from "@/server/sync-store";
import { canonical, cleanRecord, type SyncRequest } from "./sync-records";
import type { Account, Wish } from "./types";

let server: DatabaseSync;
beforeEach(() => {
  server = new DatabaseSync(":memory:");
  createSyncTables(server);
});

const UID = "600000001";
const account = (extra: Partial<Account> = {}): Account => ({
  uid: UID,
  server: "os_usa",
  nickname: "Test",
  createdAt: 1,
  ...extra,
});
const wish = (id: string, name = "Qiqi", extra: Partial<Wish> = {}): Wish => ({
  uid: UID,
  id,
  type: "301",
  itemId: "10000035",
  name,
  kind: "character",
  rarity: 5,
  time: "2026-12-01 12:00:00",
  source: "manual",
  ...extra,
});

/** A browser with its own empty database, talking to the shared server. */
async function openDevice(user = "user-1") {
  vi.resetModules();
  Dexie.dependencies.indexedDB = new IDBFactory();
  Dexie.dependencies.IDBKeyRange = IDBKeyRange;
  const { db, deleteAccount } = await import("./db");
  const sync = await import("./sync");
  let requests = 0;
  const send = async (request: SyncRequest) => {
    requests++;
    if (request.owner !== user) throw new sync.SignedOutError();
    return syncRecords(server, user, JSON.parse(JSON.stringify(request)));
  };
  return {
    db,
    deleteAccount,
    send,
    ...sync,
    sync: (pull = true, via = send) => sync.syncNow({ pull, send: via }),
    names: async () => (await db.wishes.orderBy(":id").toArray()).map((w) => `${w.id}:${w.name}`),
    requests: () => requests,
  };
}

/** Two devices that both already hold the same account and three wishes. */
async function openPair() {
  const a = await openDevice();
  await a.db.accounts.add(account());
  await a.db.wishes.bulkAdd([wish("1"), wish("2"), wish("3")]);
  await a.connect("user-1", true);
  await a.sync();
  const b = await openDevice();
  await b.connect("user-1", true);
  await b.sync();
  return { a, b };
}

describe("syncing two devices", () => {
  it("fills a new device", async () => {
    const { b } = await openPair();
    expect(await b.names()).toEqual(["1:Qiqi", "2:Qiqi", "3:Qiqi"]);
    expect(await b.db.accounts.toArray()).toEqual([account()]);
  });

  it("carries additions, edits and deletions both ways", async () => {
    const { a, b } = await openPair();
    await a.db.wishes.add(wish("4", "Mona"));
    await a.db.wishes.delete([UID, "1"]);
    await b.db.wishes.update([UID, "2"], { name: "Jean" });
    await a.sync();
    await b.sync();
    await a.sync();
    const expected = ["2:Jean", "3:Qiqi", "4:Mona"];
    expect(await a.names()).toEqual(expected);
    expect(await b.names()).toEqual(expected);
  });

  it("keeps an edit over a deletion, whichever syncs first", async () => {
    for (const editFirst of [true, false]) {
      server.exec("DELETE FROM sync_records");
      const { a, b } = await openPair();
      await a.db.wishes.update([UID, "1"], { name: "Edited" });
      await b.db.wishes.delete([UID, "1"]);
      for (const device of editFirst ? [a, b, a] : [b, a, b]) await device.sync();
      expect(await a.names()).toContain("1:Edited");
      expect(await b.names()).toContain("1:Edited");
    }
  });

  it("settles two edits of the same wish on the last one synced", async () => {
    const { a, b } = await openPair();
    await a.db.wishes.update([UID, "1"], { name: "From A" });
    await b.db.wishes.update([UID, "1"], { name: "From B" });
    await a.sync();
    await b.sync();
    await a.sync();
    expect((await a.names())[0]).toBe("1:From B");
    expect((await b.names())[0]).toBe("1:From B");
  });

  it("doesn't lose an edit made while a sync is on its way", async () => {
    const { a, b } = await openPair();
    await b.db.wishes.update([UID, "1"], { name: "From B" });
    await b.sync();
    let edited = false;
    await a.sync(true, async (request) => {
      const response = await a.send(request);
      if (!edited) await a.db.wishes.update([UID, "1"], { name: "Typed just now" });
      edited = true;
      return response;
    });
    expect((await a.names())[0]).toBe("1:Typed just now");
    await a.sync();
    await b.sync();
    expect((await b.names())[0]).toBe("1:Typed just now");
  });

  it("moves long histories in several rounds", async () => {
    const a = await openDevice();
    await a.db.accounts.add(account());
    await a.db.wishes.bulkAdd(Array.from({ length: 5200 }, (_, i) => wish(String(10_000 + i))));
    await a.connect("user-1", true);
    await a.sync();
    const b = await openDevice();
    await b.connect("user-1", true);
    await b.sync();
    expect(await b.db.wishes.count()).toBe(5200);
    expect(b.requests()).toBeGreaterThan(1);
  }, 60_000);

  it("stays quiet when nothing changed", async () => {
    const { a } = await openPair();
    const before = a.requests();
    await a.sync(false);
    expect(a.requests()).toBe(before);
    await a.sync(true);
    expect(a.requests()).toBe(before + 1);
  });

  it("removes a deleted account everywhere", async () => {
    const { a, b } = await openPair();
    await a.deleteAccount(UID);
    await a.sync();
    await b.sync();
    expect(await b.db.accounts.count()).toBe(0);
    expect(await b.db.wishes.count()).toBe(0);
  });
});

describe("keeping people apart", () => {
  it("never uploads the sample account", async () => {
    const a = await openDevice();
    await a.db.accounts.add(account({ sample: true }));
    await a.db.wishes.add(wish("1"));
    await a.connect("user-1", true);
    await a.sync();
    expect(server.prepare("SELECT COUNT(*) AS n FROM sync_records").get()).toEqual({ n: 0 });
  });

  it("asks nothing of the other side when leaving", async () => {
    const { a, b } = await openPair();
    await a.disconnect(false);
    expect(await a.db.wishes.count()).toBe(0);
    await a.sync();
    await b.sync();
    expect(await b.names()).toHaveLength(3);
  });

  it("can replace what's here instead of merging it", async () => {
    await openPair();
    const c = await openDevice();
    await c.db.accounts.add(account({ uid: "700000001", server: "os_euro" }));
    await c.db.wishes.add(wish("9", "Someone else's", { uid: "700000001" }));
    await c.connect("user-1", false);
    await c.sync();
    expect(await c.names()).toEqual(["1:Qiqi", "2:Qiqi", "3:Qiqi"]);
    expect((await c.db.accounts.toArray()).map((x) => x.uid)).toEqual([UID]);
  });

  it("drops a reply that arrives after signing out", async () => {
    const { a, b } = await openPair();
    await b.db.wishes.add(wish("7", "From B"));
    await b.sync();
    const late = a.sync(true, async (request) => {
      const response = await a.send(request);
      await a.disconnect(false);
      return response;
    });
    await expect(late).rejects.toThrow();
    expect(await a.db.wishes.count()).toBe(0);
  });

  it("refuses to sync into another player's account", async () => {
    const { a } = await openPair();
    await a.db.settings.put({ key: "syncOwner", value: "user-2" });
    await expect(a.sync()).rejects.toThrow();
  });

  it("keeps users separate on the server", async () => {
    await openPair();
    const other = syncRecords(server, "user-2", { cursor: 0, changes: [] });
    expect(other.records).toEqual([]);
    deleteSyncRecords(server, "user-1");
    expect(server.prepare("SELECT COUNT(*) AS n FROM sync_records").get()).toEqual({ n: 0 });
  });
});

describe("a server that lost data", () => {
  it("gets everything back from the devices", async () => {
    const { a, b } = await openPair();
    server.exec("DELETE FROM sync_records");
    await a.sync();
    await b.sync();
    expect(await a.names()).toHaveLength(3);
    expect(syncRecords(server, "user-1", { cursor: 0, changes: [] }).records).toHaveLength(4);
  });
});

describe("records from outside", () => {
  it("accepts real ones and drops unknown fields", () => {
    expect(cleanRecord("wish", `${UID}|1`, { ...wish("1"), extra: "<script>" })).toEqual(wish("1"));
    expect(cleanRecord("wish", `${UID}|1`, wish("1", "Qiqi", { undated: true }))).toEqual(
      wish("1", "Qiqi", { undated: true }),
    );
    expect(cleanRecord("wish", `${UID}|1`, wish("1", "Qiqi", { result: "radiance" }))).toEqual(
      wish("1", "Qiqi", { result: "radiance" }),
    );
    const full = account({
      start: { character: { pity: 10, guaranteed: true } },
      background: "UI_NameCardPic_Hutao_P",
    });
    expect(cleanRecord("account", UID, full)).toEqual(full);
  });

  it("rejects anything malformed", () => {
    expect(cleanRecord("wish", `${UID}|2`, wish("1"))).toBeNull();
    expect(cleanRecord("wish", `${UID}|1`, wish("1", "x".repeat(500)))).toBeNull();
    expect(cleanRecord("wish", `${UID}|1`, { ...wish("1"), rarity: 6 })).toBeNull();
    expect(cleanRecord("wish", `${UID}|1`, { ...wish("1"), time: "soon" })).toBeNull();
    expect(cleanRecord("wish", `${UID}|1`, { ...wish("1"), undated: false })).toBeNull();
    expect(cleanRecord("account", UID, account({ background: '"><img>' }))).toBeNull();
    expect(cleanRecord("account", UID, null)).toBeNull();
  });

  it("skips invalid records without retrying forever", async () => {
    const a = await openDevice();
    await a.db.accounts.add(account());
    await a.db.wishes.bulkAdd([wish("1"), wish("2", "x".repeat(500))]);
    await a.connect("user-1", true);
    await a.sync();
    const before = a.requests();
    await a.sync(false);
    expect(a.requests()).toBe(before);
    expect(await a.db.wishes.count()).toBe(2);
  });

  it("writes records the same way whatever their field order", () => {
    expect(canonical({ b: 1, a: { d: undefined, c: "x" } })).toBe(canonical({ a: { c: "x" }, b: 1 }));
  });
});
