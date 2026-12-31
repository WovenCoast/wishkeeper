import type { Banner, BannerMoment, BannerType, Catalog, Item, Wish } from "./types";
import { isBannerType } from "./pools";
import { momentToMs, msToWall, wallToMs } from "./time";

/** Standard-pool characters who also had their own banner once, so "was ever featured" can't identify them. */
const STANDARD_ONCE_FEATURED = new Set(["Keqing", "Tighnari", "Dehya", "Yumemizuki Mizuki"]);

export interface YattaItem {
  id: number | string;
  rank: number;
  name: string;
  icon: string;
  element?: string | null;
  isWeaponSkin?: boolean;
}

export interface SnapBanner {
  Name: string;
  Version: string;
  Order: number;
  From: string;
  To: string;
  Type: number;
  UpOrangeList: number[];
  UpPurpleList: number[];
}

export interface CalendarBanner {
  name: string;
  version: string;
  characters: { id: number; rarity: number | string }[];
  weapons: { id: number; rarity: number | string }[];
  start_time: number;
  end_time: number;
}

const ELEMENTS: Record<string, string> = {
  Ice: "Cryo",
  Wind: "Anemo",
  Electric: "Electro",
  Water: "Hydro",
  Fire: "Pyro",
  Rock: "Geo",
  Grass: "Dendro",
};

export function normaliseItems(avatars: YattaItem[], weapons: YattaItem[]): Item[] {
  const items: Item[] = [];
  for (const a of avatars) {
    // Ids with a suffix are the Traveler's elements, which can't be wished for.
    if (!/^\d+$/.test(String(a.id))) continue;
    items.push({
      id: String(a.id),
      name: a.name,
      kind: "character",
      rarity: a.rank,
      icon: a.icon,
      element: a.element ? ELEMENTS[a.element] : undefined,
    });
  }
  for (const w of weapons) {
    if (w.isWeaponSkin || w.rank < 3) continue;
    items.push({ id: String(w.id), name: w.name, kind: "weapon", rarity: w.rank, icon: w.icon });
  }
  return items;
}

/**
 * Banners that open with a version update (06:00 UTC+8) go live everywhere at once.
 * Every other start and end time is local to each server.
 */
function toMoment(iso: string): BannerMoment {
  const wall = iso.slice(0, 19);
  return { wall, global: Number(wall.slice(11, 13)) < 12 };
}

export function normaliseBanners(raw: SnapBanner[]): Banner[] {
  return raw
    .filter((b) => isBannerType(String(b.Type)))
    .map((b) => ({
      name: b.Name,
      version: b.Version,
      phase: b.Order,
      type: String(b.Type) as BannerType,
      start: toMoment(b.From),
      end: toMoment(b.To),
      five: b.UpOrangeList.map(String),
      four: b.UpPurpleList.map(String),
    }));
}

/** Adds banners from the live calendar that the main history list doesn't have yet. */
export function mergeCalendar(banners: Banner[], calendar: CalendarBanner[]): Banner[] {
  const merged = [...banners];
  for (const c of calendar) {
    const items = [...c.characters, ...c.weapons];
    const five = items.filter((i) => Number(i.rarity) === 5).map((i) => String(i.id));
    if (five.length === 0) continue;

    const start = c.start_time * 1000;
    const end = c.end_time * 1000;
    const known = merged.some(
      (b) => momentToMs(b.start, 8) < end && momentToMs(b.end, 8) > start && five.some((id) => b.five.includes(id)),
    );
    if (known) continue;

    let type: BannerType;
    if (c.characters.length > 0 && c.weapons.length > 0) type = "500";
    else if (c.weapons.length > 0) type = "302";
    else type = c.name.trim().endsWith("2") ? "400" : "301";

    const opening = toMoment(msToWall(start, 8).replace(" ", "T"));
    merged.push({
      name: c.name,
      version: c.version,
      phase: opening.global ? 1 : 2,
      type,
      start: opening,
      end: toMoment(msToWall(end, 8).replace(" ", "T")),
      five,
      four: items.filter((i) => Number(i.rarity) === 4).map((i) => String(i.id)),
    });
  }
  return merged;
}

export interface CatalogIndex {
  catalog: Catalog;
  byId: Map<string, Item>;
  byName: Map<string, Item>;
  /** Fallback for pulls no known banner covers. */
  isLimited(item: Item): boolean;
}

export function indexCatalog(catalog: Catalog): CatalogIndex {
  const featured = new Set(
    catalog.banners.filter((b) => b.type === "301" || b.type === "400").flatMap((b) => b.five),
  );
  return {
    catalog,
    byId: new Map(catalog.items.map((i) => [i.id, i])),
    byName: new Map(catalog.items.map((i) => [i.name.toLowerCase(), i])),
    isLimited: (item) => featured.has(item.id) && !STANDARD_ONCE_FEATURED.has(item.name),
  };
}

export function findItem(index: CatalogIndex, id: string, name: string): Item | undefined {
  return index.byId.get(id) ?? index.byName.get(name.toLowerCase());
}

const TRAVELER_ICONS: Record<string, string> = {
  "10000005": "UI_AvatarIcon_PlayerBoy",
  "10000007": "UI_AvatarIcon_PlayerGirl",
};

/** Finds a playable character, including the Traveler, who the catalogue leaves out because they can't be wished for. */
export function findCharacter(index: CatalogIndex, id: string): Item {
  const known = index.byId.get(id);
  if (known) return known;
  const icon = TRAVELER_ICONS[id];
  return { id, name: icon ? "Traveler" : "New character", kind: "character", rarity: 5, icon: icon ?? "" };
}

export function bannerKey(banner: Banner): string {
  return `${banner.type}|${banner.start.wall}|${banner.five.join()}`;
}

/** Names a banner by who's on it. Chronicled banners feature too many items for that. */
export function bannerTitle(banner: Banner, index: CatalogIndex): string {
  if (banner.five.length > 2) return banner.name;
  return banner.five.map((id) => index.byId.get(id)?.name ?? "New item").join(" and ");
}

export function bannersAt(banners: Banner[], ms: number, serverTz: number): Banner[] {
  return banners.filter((b) => momentToMs(b.start, serverTz) <= ms && ms <= momentToMs(b.end, serverTz));
}

/** Finds the specific event banner matching a wish's type and timestamp, if any. */
export function bannerForWish(banners: Banner[], wish: Wish, serverTz: number): Banner | undefined {
  return bannersAt(banners, wallToMs(wish.time, serverTz), serverTz).find((b) => b.type === wish.type);
}

/** Finds the game version for a wish, even when no specific banner was picked (e.g. dated or Standard pulls). */
export function versionAt(banners: Banner[], wish: Wish, serverTz: number): string | undefined {
  const matched = bannerForWish(banners, wish, serverTz);
  if (matched) return matched.version;
  if (wish.undated) return undefined;
  return bannersAt(banners, wallToMs(wish.time, serverTz), serverTz)[0]?.version;
}
