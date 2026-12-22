import { bannersAt, type CatalogIndex } from "./catalog";
import { msToWall } from "./time";
import type { Account, BannerType, Item, Rarity, Wish } from "./types";

const SAMPLE_UID = "600000000";
const SAMPLE_TZ = -5;
const DAY = 86_400_000;
const STANDARD_FIVES = ["Jean", "Diluc", "Qiqi", "Mona", "Keqing", "Tighnari", "Dehya"];
const STANDARD_WEAPONS = ["Amos' Bow", "Skyward Harp", "Skyward Blade", "Wolf's Gravestone", "Lost Prayer to the Sacred Winds"];

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

export function sampleAccount(now: number): Account {
  const fresh = { pity: 0, guaranteed: false };
  return {
    uid: SAMPLE_UID,
    server: "os_usa",
    nickname: "Sample traveler",
    createdAt: now,
    sample: true,
    start: { character: fresh, weapon: fresh, standard: fresh },
  };
}

/** Simulates about a year of ten-pulls against the real banner schedule. */
export function sampleWishes(index: CatalogIndex, now: number): Wish[] {
  const random = seeded(20200928);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
  const resolve = (ids: string[]) => ids.flatMap((id) => index.byId.get(id) ?? []);
  const threes = index.catalog.items.filter((i) => i.rarity === 3);
  const fours = index.catalog.items.filter((i) => i.rarity === 4 && i.kind === "character");
  const named = (names: string[]) => names.flatMap((n) => index.byName.get(n.toLowerCase()) ?? []);
  const standardFives = named(STANDARD_FIVES);
  const standardWeapons = named(STANDARD_WEAPONS);

  const wishes: Wish[] = [];
  const run = (type: BannerType, softPity: number, base: number, featuredOdds: number, everyDays: number) => {
    let pity5 = 0;
    let pity4 = 0;
    let guaranteed = false;
    for (let ms = now - 360 * DAY; ms < now - DAY; ms += everyDays * DAY * (0.4 + random() * 1.2)) {
      const banner = bannersAt(index.catalog.banners, ms, SAMPLE_TZ).find((b) => b.type === type);
      if (type !== "200" && !banner) continue;
      for (let i = 0; i < 10; i++) {
        pity5++;
        pity4++;
        const rate = base * (1 + 10 * Math.max(0, pity5 - softPity + 1));
        let item: Item;
        if (random() < rate) {
          const featured = resolve(banner?.five ?? []);
          const win: boolean = featured.length > 0 && (guaranteed || random() < featuredOdds);
          item = pick(win ? featured : type === "302" ? standardWeapons : standardFives);
          guaranteed = !win;
          pity5 = 0;
        } else if (pity4 >= 10 || random() < 0.051) {
          item = pick(banner && random() < 0.5 ? resolve(banner.four) : fours);
          pity4 = 0;
        } else {
          item = pick(threes);
        }
        wishes.push({
          uid: SAMPLE_UID,
          id: String(1_000_000_000 + wishes.length),
          type,
          itemId: item.id,
          name: item.name,
          kind: item.kind,
          rarity: item.rarity as Rarity,
          time: msToWall(ms, SAMPLE_TZ),
          source: "file",
        });
      }
    }
  };
  run("301", 74, 0.006, 0.55, 5);
  run("302", 63, 0.007, 0.75, 21);
  run("200", 74, 0.006, 0, 16);
  return wishes;
}
