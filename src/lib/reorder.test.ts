import { describe, expect, it } from "vitest";
import { pageAfter } from "./history-pages";
import { addDuds, moveEntry, retimeEntry, setDuds, tenPull, timeInMinute, undatedTime, type Changes } from "./reorder";
import { sortWishes } from "./stats";
import type { Item, Wish } from "./types";

const day = "2026-12-01";
const none = new Map<string, number>();
const entry = (id: string, time: string, extra: Partial<Wish> = {}): Wish => ({
  uid: "600000001",
  id,
  type: "301",
  itemId: "",
  name: id,
  kind: "character",
  rarity: 4,
  time: `${day} ${time}`,
  source: "manual",
  ...extra,
});
const duds = (id: string, time: string, untracked: number) => entry(id, time, { rarity: 3, name: "", untracked });

let serial = 0;
const create = () => duds(`new-${serial++}`, "00:00:00", 1);

const apply = (list: Wish[], { save, remove }: Changes) => {
  const map = new Map(list.map((w) => [w.id, w]));
  remove.forEach((w) => map.delete(w.id));
  save.forEach((w) => map.set(w.id, w));
  return sortWishes([...map.values()]);
};
/** Oldest first, one dash per dud. */
const shape = (list: Wish[]) => list.map((w) => (w.untracked ? "-".repeat(w.untracked) : w.name)).join("");

describe("moving entries", () => {
  const list = [entry("a", "10:00:00"), entry("b", "12:00:00"), entry("c", "14:00:00")];
  const moved = (id: string, to: number, fits?: (time: string) => boolean) =>
    moveEntry(list, none, id, to, create, fits).save.map((w) => [w.id, w.time.slice(11)]);

  it("lands one second from the closer neighbour", () => {
    expect(moved("c", 1)).toEqual([["c", "11:59:59"]]);
    expect(moved("a", 1)).toEqual([["a", "12:00:01"]]);
    expect(moved("c", 0)).toEqual([["c", "09:59:59"]]);
    expect(moved("a", 2)).toEqual([["a", "14:00:01"]]);
    expect(moved("b", 1)).toEqual([]);
  });

  it("prefers the side that suits the entry", () => {
    expect(moved("c", 1, (time) => time < `${day} 11:00:00`)).toEqual([["c", "10:00:01"]]);
  });

  it("nudges entries that share a second", () => {
    const same = ["a", "b", "c", "d"].map((id) => entry(id, "12:00:00"));
    expect(shape(apply(same, moveEntry(same, none, "d", 1, create)))).toBe("adbc");
  });

  it("crosses midnight", () => {
    const night = [entry("x", "00:00:00"), entry("y", "05:00:00")];
    expect(moveEntry(night, none, "y", 0, create).save[0].time).toBe("2026-11-30 23:59:59");
  });

  const mixed = [
    entry("a", "10:00:00"),
    duds("g1", "11:00:00", 3),
    entry("b", "12:00:00"),
    duds("g2", "13:00:00", 2),
    entry("c", "14:00:00"),
  ];

  it("drops between duds, splitting their block", () => {
    expect(shape(mixed)).toBe("a---b--c");
    expect(shape(apply(mixed, moveEntry(mixed, none, "c", 6, create)))).toBe("a---b-c-");
    expect(shape(apply(mixed, moveEntry(mixed, none, "c", 2, create)))).toBe("a-c--b--");
    expect(shape(apply(mixed, moveEntry(mixed, none, "a", 7, create)))).toBe("---b--ca");
    const back = apply(mixed, moveEntry(mixed, none, "b", 2, create));
    expect(shape(back)).toBe("a-b----c");
    expect(shape(apply(back, moveEntry(back, none, "b", 4, create)))).toBe("a---b--c");
  });

  it("never loses or adds a pull, wherever an entry goes", () => {
    for (const id of ["a", "b", "c"]) {
      for (let to = 0; to < 8; to++) {
        const result = shape(apply(mixed, moveEntry(mixed, none, id, to, create)));
        expect([...result].sort().join("")).toBe("-----abc");
        expect(result[to]).toBe(id);
      }
    }
  });

  it("puts new entries after others from the same minute", () => {
    expect(timeInMinute(`${day} 12:00`, list)).toBe(`${day} 12:00:01`);
    expect(timeInMinute(`${day} 13:00`, list)).toBe(`${day} 13:00:00`);
  });
});

describe("changing a date", () => {
  const list = [entry("a", "10:00:00"), duds("g", "13:59:59", 2), entry("b", "14:00:00"), entry("c", "18:00:00")];
  const retimed = (id: string, time: string) => apply(list, retimeEntry(list, none, id, `${day} ${time}`, create));

  it("takes the duds before it along", () => {
    const result = retimed("b", "11:00:00");
    expect(shape(result)).toBe("a--bc");
    expect(result.map((w) => w.time.slice(11))).toEqual(["10:00:00", "10:59:59", "11:00:00", "18:00:00"]);
  });

  it("goes past other entries", () => {
    expect(shape(retimed("b", "19:00:00"))).toBe("a--cb");
    expect(shape(retimed("c", "09:00:00"))).toBe("ca--b");
  });

  it("clears the undated flag when given a date, but keeps it when dragged", () => {
    const undated = [entry("a", "10:00:00", { undated: true }), entry("b", "10:00:01", { undated: true })];
    const dated = apply(undated, retimeEntry(undated, none, "a", `${day} 10:00:00`, create));
    expect(dated.find((w) => w.id === "a")!.undated).toBeUndefined();

    const dragged = apply(undated, moveEntry(undated, none, "a", 1, create));
    expect(dragged.find((w) => w.id === "a")!.undated).toBe(true);
  });

  it("picks timestamps inside a banner window for undated entries", () => {
    const start = `${day} 06:00:00`;
    const anchor = `${day} 07:00:00`;
    const end = `${day} 18:00:00`;
    const outside = [entry("old", "05:00:00"), entry("next", "20:00:00")];
    expect(undatedTime(anchor, start, end, outside)).toBe(anchor);
    const first = entry("a", "07:00:00", { undated: true });
    expect(undatedTime(anchor, start, end, [...outside, first])).toBe(`${day} 07:00:01`);
    expect(undatedTime(`${day} 19:00:00`, start, end, [])).toBe(end);
  });
});

describe("duds between entries", () => {
  const list = [entry("a", "12:00:00"), entry("b", "12:00:01")];
  const set = (from: Wish[], before: string | undefined, count: number, implied = none) =>
    apply(from, setDuds(from, implied, before, count, create));

  it("adds, changes and clears a gap", () => {
    const three = set(list, "b", 3);
    expect(shape(three)).toBe("a---b");
    expect(shape(set(three, "b", 5))).toBe("a-----b");
    expect(shape(set(three, "b", 0))).toBe("ab");
  });

  it("works before the oldest and after the newest entry", () => {
    expect(shape(set(set(list, "a", 4), undefined, 2))).toBe("----ab--");
  });

  it("puts new ones on top, joining a run that's already there", () => {
    const now = `${day} 20:00:00`;
    const first = addDuds(list, 3, now, create);
    expect(shape(sortWishes([...list, first]))).toBe("ab---");
    const more = addDuds([...list, first], 2, now, create);
    expect(more).toEqual({ ...first, untracked: 5 });
    expect(addDuds([], 1, now, create).time).toBe(now);
  });

  it("trims several blocks from the newest end", () => {
    const blocks = [entry("a", "10:00:00"), duds("g1", "10:10:00", 4), duds("g2", "10:20:00", 3), entry("b", "11:00:00")];
    expect(set(blocks, "b", 5).map((w) => w.untracked)).toEqual([undefined, 4, 1, undefined]);
    expect(set(blocks, "b", 2).map((w) => w.untracked)).toEqual([undefined, 2, undefined]);
    expect(set(blocks, "b", 9).map((w) => w.untracked)).toEqual([undefined, 4, 5, undefined]);
  });

  it("keeps a typed-in pity in step with the list", () => {
    const five = [entry("a", "10:00:00", { rarity: 5 }), entry("b", "12:00:00", { rarity: 5, pity: 40 })];
    const implied = new Map([["b", 39]]);
    const fewer = set(five, "b", 30, implied);
    expect(shape(fewer)).toBe(`a${"-".repeat(30)}b`);
    expect(fewer.at(-1)!.pity).toBe(31);

    const dragged = apply(five, moveEntry(five, implied, "b", 21, create));
    expect(shape(dragged)).toBe(`a${"-".repeat(20)}b${"-".repeat(19)}`);
    expect(dragged.find((w) => w.id === "b")!.pity).toBe(21);
  });
});

describe("ten-pulls", () => {
  const item = (name: string, rarity: number): Item => ({ id: name, name, kind: "character", rarity, icon: "" });
  const time = `${day} 12:00:30`;
  const ids = () => `id-${serial++}`;

  it("reads results newest first and groups the duds", () => {
    const results = [null, item("Four", 4), null, null, null, null, item("Five", 5), null, null, null];
    const wishes = tenPull(results, { uid: "1", type: "301", time }, ids);
    expect(shape(wishes)).toBe("---Five----Four-");
    expect(wishes.at(-1)!.time).toBe(time);
    expect(shape(sortWishes(wishes))).toBe("---Five----Four-");
  });

  it("comes after anything typed in at the same moment", () => {
    const wishes = tenPull([item("Four", 4), ...Array(9).fill(null)], { uid: "1", type: "301", time, after: time }, ids);
    expect(wishes.map((w) => w.time.slice(11))).toEqual(["12:00:31", "12:00:32"]);
  });
});

it("starts a new history page every five pulls", () => {
  expect([1, 5, 7, 10].map(pageAfter)).toEqual([undefined, 2, undefined, 3]);
});
