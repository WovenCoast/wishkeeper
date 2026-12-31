import { describe, expect, it } from "vitest";
import seed from "@/data/catalog-seed.json";
import { parseRankings, topPercent } from "./akasha";
import { indexCatalog, mergeCalendar, normaliseBanners, versionAt } from "./catalog";
import { planImport } from "./db";
import { groupByVersion } from "./versions";
import { sampleAccount, sampleWishes } from "./sample";
import { serverFromUid } from "./servers";
import { computeStats, sortWishes, summariseItems, VERSION_2_0_MS, VERSION_5_0_MS, weaponMaxFatePoints } from "./stats";
import { momentToMs } from "./time";
import type { Account, BannerType, Catalog, Rarity, Wish } from "./types";
import { parseUigf, toUigf } from "./uigf";
import { parseWishLink } from "./wish-link";

const index = indexCatalog(seed as Catalog);
const account: Account = { uid: "600000001", server: "os_usa", nickname: "Test", createdAt: 0 };

let serial = 0;
function wish(name: string, rarity: Rarity, time: string, extra: Partial<Wish> = {}): Wish {
  return {
    uid: account.uid,
    id: String(1000 + serial++),
    type: "301" as BannerType,
    itemId: index.byName.get(name.toLowerCase())?.id ?? "",
    name,
    kind: "character",
    rarity,
    time,
    source: "link",
    ...extra,
  };
}
const filler = (count: number, time: string, extra: Partial<Wish> = {}) =>
  Array.from({ length: count }, () => wish("Cool Steel", 3, time, { kind: "weapon", ...extra }));
const stats = (wishes: Wish[], acc = account) => computeStats(wishes, acc, index, -5);

// Anastasya's banner (7.3 phase 1) and Zibai's (7.2 phase 2).
const DEC = "2026-12-20 12:00:00";
const NOV = "2026-11-30 12:00:00";

describe("pity and 50/50", () => {
  it("tracks a loss, the guarantee after it, then a win", () => {
    const result = stats([
      ...filler(9, NOV),
      wish("Qiqi", 5, NOV),
      ...filler(79, "2026-11-30 13:00:00"),
      wish("Zibai", 5, "2026-11-30 13:00:00"),
      ...filler(19, DEC),
      wish("Anastasya", 5, DEC),
      ...filler(5, "2026-12-20 13:00:00"),
    ]).character;

    expect(result.fives.map((f) => [f.name, f.pity, f.outcome])).toEqual([
      ["Qiqi", 10, "lost"],
      ["Zibai", 80, "guaranteed"],
      ["Anastasya", 20, "won"],
    ]);
    expect(result).toMatchObject({ pity: 5, guaranteed: false, won: 1, lost: 1, winRate: 0.5, total: 115 });
  });

  it("computes average pulls per featured 5★, active loss streak, and standard balance", () => {
    const acc = { ...account, start: { character: { pity: 0, guaranteed: false } } };
    const char = stats(
      [
        ...filler(9, NOV),
        wish("Qiqi", 5, NOV),
        ...filler(79, "2026-11-30 13:00:00"),
        wish("Zibai", 5, "2026-11-30 13:00:00"),
        ...filler(19, DEC),
        wish("Qiqi", 5, DEC),
        ...filler(29, "2026-12-20 13:00:00"),
        wish("Anastasya", 5, "2026-12-20 13:00:00"),
      ],
      acc,
    ).character;
    // Two featured cycles: (10 + 80 = 90) and (20 + 30 = 50), average 70.
    expect(char.averageFeaturedPity).toBe(70);
    // Two 50/50 losses in a row (guarantees don't break the loss streak).
    expect(char.currentLossStreak).toBe(2);

    const std = stats([
      ...filler(10, NOV, { type: "200" }),
      wish("Qiqi", 5, NOV, { type: "200" }),
      ...filler(20, DEC, { type: "200" }),
      wish("Skyward Harp", 5, DEC, { type: "200", kind: "weapon" }),
      ...filler(5, "2026-12-20 13:00:00", { type: "200" }),
    ]).standard;
    expect(std.sinceCharacter5).toBe(26);
    expect(std.sinceWeapon5).toBe(5);
  });

  it("tracks Capturing Radiance counter (0–3) since version 5.0", () => {
    const acc = { ...account, start: { character: { pity: 0, guaranteed: false } } };
    const pre50 = "2023-01-01 12:00:00";
    // Pre-5.0 losses don't advance the counter; post-5.0 starts at 1 -> 2 -> 3 -> auto radiance -> resets to 1.
    const char = stats(
      [
        wish("Qiqi", 5, pre50),
        wish("Raiden Shogun", 5, "2023-01-02 12:00:00"),
        wish("Qiqi", 5, NOV), // loss: 1 -> 2
        wish("Zibai", 5, "2026-11-30 13:00:00"), // guaranteed: stays 2
        wish("Qiqi", 5, DEC), // loss: 2 -> 3
        wish("Anastasya", 5, "2026-12-20 13:00:00"), // guaranteed: stays 3
        wish("Anastasya", 5, "2026-12-20 14:00:00"), // 50/50 at counter 3 -> auto Capturing Radiance, resets to 1
      ],
      acc,
    ).character;
    expect(char.fives.map((f) => f.outcome)).toEqual([
      "lost",
      "guaranteed",
      "lost",
      "guaranteed",
      "lost",
      "guaranteed",
      "radiance",
    ]);
    expect(char.radiance).toBe(1);
    expect(char.radianceCount).toBe(1);

    // Winning from counter 1 drops it to 0.
    const won = stats([wish("Anastasya", 5, DEC)], acc).character;
    expect(won.radiance).toBe(0);
  });

  it("tracks Weapon Epitomized Path eras (0 pre-2.0, 2 in 2.0–4.8, 1 since 5.0)", () => {
    expect(weaponMaxFatePoints(VERSION_2_0_MS - 1)).toBe(0);
    expect(weaponMaxFatePoints(VERSION_2_0_MS)).toBe(2);
    expect(weaponMaxFatePoints(VERSION_5_0_MS - 1)).toBe(2);
    expect(weaponMaxFatePoints(VERSION_5_0_MS)).toBe(1);

    const acc = { ...account, start: { weapon: { pity: 0, guaranteed: false } } };
    // Version 2.0 weapon banner (2021-07-21 to 2021-08-10): 2 Fate Points (2/1).
    const v20Banner = index.catalog.banners.find((b) => b.type === "302" && b.version === "2.0" && b.phase === 1)!;
    const featA = index.byId.get(v20Banner.five[0])!.name;
    const featB = index.byId.get(v20Banner.five[1])!.name;
    const oldEra = stats(
      [
        wish("Skyward Blade", 5, "2021-07-22 12:00:00", { type: "302", kind: "weapon" }), // off-banner loss: 1/2 FP, guar featured
        wish(featB, 5, "2021-07-22 12:01:00", { type: "302", kind: "weapon", result: "lost" }), // wrong featured: 2/2 FP, not off-banner guar
        wish(featA, 5, "2021-07-22 12:02:00", { type: "302", kind: "weapon" }), // 2/2 FP -> guaranteed!
      ],
      acc,
    ).weapon;
    expect(oldEra.fives.map((f) => f.outcome)).toEqual(["lost", "lost", "guaranteed"]);
    expect(oldEra.weaponBannerFate?.points).toBe(0);
    expect(oldEra.weaponBannerFate?.max).toBe(2);

    // Version 7.3 weapon banner (post-5.0): 1 Fate Point (1/1).
    const v73Banner = index.catalog.banners.find((b) => b.type === "302" && b.version === "7.3" && b.phase === 1)!;
    const wA = index.byId.get(v73Banner.five[0])!.name;
    const wB = index.byId.get(v73Banner.five[1])!.name;
    const newEra = stats(
      [
        wish(wB, 5, DEC, { type: "302", kind: "weapon", result: "lost" }), // wrong featured: 1/1 FP
        wish(wA, 5, "2026-12-20 13:00:00", { type: "302", kind: "weapon" }), // 1/1 FP -> guaranteed!
      ],
      acc,
    ).weapon;
    expect(newEra.fives.map((f) => f.outcome)).toEqual(["lost", "guaranteed"]);
    expect(newEra.weaponBannerFate?.max).toBe(1);
  });

  it("treats the first 5★ as a minimum and leaves it out of the average", () => {
    const result = stats([...filler(9, NOV), wish("Zibai", 5, NOV), ...filler(29, DEC), wish("Anastasya", 5, DEC)]);
    expect(result.character.fives[0]).toMatchObject({ pity: 10, atLeast: true, outcome: "unknown" });
    expect(result.character.averagePity).toBe(30);
  });

  it("uses the starting point when one is set", () => {
    const acc = { ...account, start: { character: { pity: 60, guaranteed: true } } };
    const five = stats([...filler(9, NOV), wish("Zibai", 5, NOV)], acc).character.fives[0];
    expect(five).toMatchObject({ pity: 70, atLeast: false, outcome: "guaranteed" });
  });

  it("shares pity between both character banners but not with weapons", () => {
    const result = stats([
      ...filler(10, DEC),
      ...filler(10, DEC, { type: "400" }),
      ...filler(10, DEC, { type: "302" }),
      wish("Danica", 5, "2026-12-20 13:00:00", { type: "400" }),
    ]);
    expect(result.character.fives[0].pity).toBe(21);
    expect(result.weapon.pity).toBe(10);
  });

  it("falls back to the item when no banner covers the date", () => {
    const future = "2030-01-01 00:00:00";
    const acc = { ...account, start: { character: { pity: 0, guaranteed: false } } };
    const outcomes = stats(
      [wish("Raiden Shogun", 5, future), wish("Keqing", 5, future), wish("Someone New", 5, future)],
      acc,
    ).character.fives.map((f) => f.outcome);
    expect(outcomes).toEqual(["won", "lost", "guaranteed"]);
  });

  it("orders ten-pulls by record id, including ids of different lengths", () => {
    const ids = ["1766000000000000010", "1766000000000000009", "999"];
    expect(sortWishes(ids.map((id) => wish("Qiqi", 5, DEC, { id }))).map((w) => w.id)).toEqual(ids.reverse());
  });
});

describe("manual entries", () => {
  const manual = { source: "manual" as const };

  it("counts the pulls implied by a stated pity", () => {
    const result = stats([
      wish("Qiqi", 5, NOV, { ...manual, id: "manual-1", pity: 77 }),
      wish("Zibai", 5, "2026-12-01 12:00:00", { ...manual, id: "manual-2", pity: 40 }),
    ]).character;
    expect(result.fives.map((f) => [f.pity, f.atLeast, f.outcome])).toEqual([
      [77, false, "lost"],
      [40, false, "guaranteed"],
    ]);
    expect(result.total).toBe(117);
  });

  it("adds untracked pulls to the count", () => {
    const result = stats([wish("", 3, DEC, { ...manual, untracked: 34 })]).character;
    expect(result).toMatchObject({ pity: 34, total: 34 });
    expect(result.run).toHaveLength(34);
  });

  it("counts a few duds towards 4★ pity, but not an impossible number", () => {
    const four = wish("Xingqiu", 4, "2026-12-20 13:00:00", { ...manual, id: "manual-4" });
    const block = (untracked: number) => wish("", 3, "2026-12-20 14:00:00", { ...manual, id: "manual-5", untracked });
    expect(stats([four, block(6)]).character).toMatchObject({ pity: 7, pity4: 6, run: [4, 3, 3, 3, 3, 3, 3] });
    expect(stats([four, block(30)]).character).toMatchObject({ pity: 31, pity4: undefined });
  });

  it("lists what the current run is made of", () => {
    const acc = { ...account, start: { character: { pity: 2, guaranteed: false } } };
    const run = (wishes: Wish[]) => stats(wishes, acc).character.run;
    const four = wish("Xingqiu", 4, "2026-12-20 13:00:00", { ...manual, id: "manual-4", pity: 4 });
    expect(run([...filler(2, DEC), four])).toEqual([null, null, 3, 3, 3, 4]);
    expect(run([wish("Qiqi", 5, NOV), ...filler(1, DEC)])).toEqual([3]);
  });

  it("tracks the current 5★ pity at each 4★", () => {
    const res = stats([
      wish("Qiqi", 5, NOV, { ...manual, id: "manual-5", pity: 50 }),
      wish("", 3, "2026-12-01 11:59:59", { ...manual, id: "manual-3a", untracked: 7 }),
      wish("Xingqiu", 4, "2026-12-01 12:00:00", { ...manual, id: "manual-4a" }),
      wish("Bennett", 4, "2026-12-01 12:00:01", { ...manual, id: "manual-4b", pity: 9 }),
      wish("", 3, "2026-12-01 12:00:02", { ...manual, id: "manual-3b", untracked: 4 }),
      wish("Fischl", 4, "2026-12-01 12:00:03", { ...manual, id: "manual-4c" }),
    ]).character;
    expect(res.fours.map((f) => [f.name, f.pity, f.pity5, f.atLeast5])).toEqual([
      ["Xingqiu", undefined, 8, false],
      ["Bennett", 9, 17, false],
      ["Fischl", 5, 22, false],
    ]);

    const beforeFive = stats([
      wish("Xingqiu", 4, NOV, { ...manual, id: "manual-4d", pity: 5 }),
      wish("Bennett", 4, DEC, { ...manual, id: "manual-4e", pity: 7 }),
    ]).character;
    expect(beforeFive.fours.map((f) => [f.pity, f.pity5, f.atLeast5])).toEqual([
      [5, 5, true],
      [7, 12, true],
    ]);
  });

  it("finds manual entries an import would duplicate", () => {
    const inside = wish("Qiqi", 5, "2026-11-30 23:00:00", { ...manual, id: "manual-1" });
    const outside = wish("Qiqi", 5, "2025-01-01 00:00:00", { ...manual, id: "manual-2" });
    const known = wish("Qiqi", 5, NOV);
    const plan = planImport([known, wish("Zibai", 5, DEC)], [inside, outside, known]);
    expect(plan.overlapping).toEqual([inside]);
    expect(plan.newCount).toBe(1);
  });
});

describe("Akasha rankings", () => {
  const fit = {
    name: "Sword Rain",
    variant: { displayName: "220% ER" },
    weapon: { name: "Sacrificial Sword" },
    result: 2830.2,
    ranking: "~112245",
    outOf: 276591,
  };
  const page = (uid: string) =>
    JSON.stringify({
      data: [
        { uid, characterId: 10000025, name: "Xingqiu", calculations: { fit } },
        { uid, characterId: 10000032, name: "Bennett" },
      ],
    });

  it("reads a pasted page", () => {
    const rankings = parseRankings(page("600000001"), "600000001");
    expect(rankings).toHaveLength(1);
    expect(rankings[0]).toMatchObject({ position: 112245, damage: 2830, variant: "220% ER", weapon: "Sacrificial Sword" });
    expect(topPercent(rankings[0])).toBe("Top 41%");
    expect(topPercent({ ...rankings[0], position: 2 })).toBe("Top 0.01%");
  });

  it("explains what's wrong with a bad paste", () => {
    expect(() => parseRankings("hello", "600000001")).toThrow(/isn't the Akasha page/);
    expect(() => parseRankings("null", "600000001")).toThrow(/isn't the Akasha page/);
    expect(() => parseRankings('{"data":[]}', "600000001")).toThrow(/no rankings/);
    expect(() => parseRankings(page("700000001"), "600000001")).toThrow(/700000001/);
  });
});

describe("banner times", () => {
  it("opens version banners at one instant and phase 2 at local time", () => {
    const [launch, second] = normaliseBanners([
      { Name: "A", Version: "7.3", Order: 1, From: "2026-12-16T06:00:00+08:00", To: "2027-01-05T17:59:00+08:00", Type: 301, UpOrangeList: [1], UpPurpleList: [] },
      { Name: "B", Version: "7.3", Order: 2, From: "2027-01-05T18:00:00+08:00", To: "2027-01-26T14:59:00+08:00", Type: 301, UpOrangeList: [2], UpPurpleList: [] },
    ]);
    expect(momentToMs(launch.start, -5)).toBe(momentToMs(launch.start, 8));
    expect(momentToMs(launch.end, -5) - momentToMs(launch.end, 8)).toBe(13 * 3_600_000);
    expect(momentToMs(second.start, -5)).toBeGreaterThan(momentToMs(launch.end, -5));
  });

  it("groups banners into versions and phases", () => {
    const versions = groupByVersion(index.catalog.banners, -5);
    expect(versions[0].version).toBe("7.3");
    const latest = versions.find((v) => v.version === "7.2")!;
    expect(latest.phases.map((p) => p.number)).toEqual([1, 2]);
    expect(latest.phases[1].banners.map((b) => b.type)).toEqual(["301", "400", "302", "500"]);
    expect(latest.phases[1].start).toBeGreaterThan(latest.phases[0].end);
    expect(versions.filter((v) => v.phases.length > 2).map((v) => v.version)).toEqual(["1.3"]);
    // Lists saved before phases were recorded still split the same way.
    const old = index.catalog.banners.filter((b) => b.version === "7.2").map((b) => ({ ...b, phase: undefined }));
    expect(groupByVersion(old, -5)[0].phases.map((p) => p.banners.length)).toEqual([3, 4]);
  });

  it("adds calendar banners only when they're new", () => {
    const entry = (id: number) => ({
      name: "Character Event Wish 2",
      version: "7.3",
      characters: [{ id, rarity: 5 }],
      weapons: [],
      start_time: 1797375600,
      end_time: 1799143140,
    });
    const banners = index.catalog.banners;
    expect(mergeCalendar(banners, [entry(10000147)])).toHaveLength(banners.length);
    expect(mergeCalendar(banners, [entry(10009999)]).at(-1)).toMatchObject({ type: "400", five: ["10009999"] });
  });

  it("finds the banner version for dated, undated event, and standard pulls", () => {
    const banners = index.catalog.banners;
    expect(versionAt(banners, wish("Anastasya", 5, DEC), -5)).toBe("7.3");
    expect(versionAt(banners, wish("Anastasya", 5, DEC, { undated: true }), -5)).toBe("7.3");
    expect(versionAt(banners, wish("Qiqi", 5, DEC, { type: "200" }), -5)).toBe("7.3");
    expect(versionAt(banners, wish("Noelle", 4, "2020-09-28 01:00:00", { type: "100", undated: true }), -5)).toBeUndefined();
  });
});

describe("importing", () => {
  it("reads links and keeps the key intact", () => {
    const base = "https://public-operation-hk4e-sg.hoyoverse.com/gacha_info/api/getGachaLog";
    expect(parseWishLink(`  ${base}?authkey_ver=1&authkey=ab%2bc%2f%3d&game_biz=hk4e_global  `)).toMatchObject({
      authkey: "ab+c/=",
      region: "global",
    });
    expect(parseWishLink("https://x.hoyoverse.com/index.html#/log?authkey=abc").authkey).toBe("abc");
    expect(() => parseWishLink(`${base}?lang=en`)).toThrow(/no access key/);
    expect(() => parseWishLink(`${base}?authkey=a&game_biz=hkrpg_global`)).toThrow(/different HoYoverse game/);
    expect(() => parseWishLink("hello")).toThrow(/full link/);
  });

  it("round-trips through UIGF", () => {
    const wishes = [wish("Qiqi", 5, NOV), wish("Danica", 5, DEC, { type: "400" })];
    const file = JSON.parse(JSON.stringify(toUigf(account, wishes, 0)));
    expect(file.hk4e[0].list[1]).toMatchObject({ uigf_gacha_type: "301", gacha_type: "400" });
    expect(parseUigf(file, account, index)).toEqual({ wishes: wishes.map((w) => ({ ...w, source: "file" })), skipped: 0 });
  });

  it("converts timezones, skips bad rows and rejects other accounts", () => {
    const row = { gacha_type: "301", item_id: "10000035", time: "2026-12-01 01:00:00", id: "5" };
    const file = { info: {}, hk4e: [{ uid: 600000001, timezone: 8, list: [row, { ...row, id: "" }] }] };
    const parsed = parseUigf(file, account, index);
    expect(parsed.skipped).toBe(1);
    expect(parsed.wishes[0]).toMatchObject({ name: "Qiqi", rarity: 5, time: "2026-11-30 12:00:00" });
    expect(() => parseUigf(file, { ...account, uid: "700000000" }, index)).toThrow(/600000001/);
  });

  it("detects servers from UIDs", () => {
    expect(serverFromUid("612345678")?.id).toBe("os_usa");
    expect(serverFromUid("1812345678")?.id).toBe("os_asia");
    expect(serverFromUid("412345678")).toBeUndefined();
    expect(serverFromUid("61234567")).toBeUndefined();
  });
});

describe("sample history", () => {
  it("obeys the game's rules when read back", () => {
    const now = Date.UTC(2026, 11, 23);
    const wishes = sampleWishes(index, now);
    const result = computeStats(wishes, sampleAccount(now), index, -5);
    for (const pool of [result.character, result.weapon, result.standard]) {
      expect(pool.fives.length).toBeGreaterThan(2);
      for (const pull of pool.fives) expect(pull.pity).toBeLessThanOrEqual(90);
      for (const pull of pool.fours) expect(pull.pity).toBeLessThanOrEqual(11);
    }
    // Two losses in a row can't happen: a guarantee always sits between them.
    const outcomes = result.character.fives.map((f) => f.outcome);
    outcomes.forEach((o, i) => o === "lost" && i + 1 < outcomes.length && expect(outcomes[i + 1]).toBe("guaranteed"));
    expect(outcomes).toContain("won");
    expect(outcomes).toContain("lost");
    expect(summariseItems(result)[0].rarity).toBe(5);
  });
});
