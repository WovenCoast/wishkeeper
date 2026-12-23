import { cacheLife } from "next/cache";
import seed from "@/data/catalog-seed.json";
import { mergeCalendar, normaliseBanners, normaliseItems, type CalendarBanner } from "./catalog";
import type { ArtifactSet, ProfilePictures } from "./player";
import type { Banner, Catalog, Item, NameCard } from "./types";

const ITEMS_URL = "https://gi.yatta.moe/api/v2/en";
const METADATA_URL = "https://raw.githubusercontent.com/DGP-Studio/Snap.Metadata/main/Genshin/EN";
const BANNERS_URL = `${METADATA_URL}/GachaEvent.json`;
const CALENDAR_URL = "https://api.ennead.cc/mihoyo/genshin/calendar";

const SEED = seed as Catalog;

async function getJson(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

async function fetchItems(): Promise<Item[]> {
  "use cache";
  cacheLife("hours");
  const [avatars, weapons] = await Promise.all([getJson(`${ITEMS_URL}/avatar`), getJson(`${ITEMS_URL}/weapon`)]);
  const items = normaliseItems(Object.values(avatars.data.items), Object.values(weapons.data.items));
  if (items.length < SEED.items.length * 0.9) throw new Error("Item list looks incomplete");
  return items;
}

async function fetchBanners(): Promise<Banner[]> {
  "use cache";
  cacheLife("hours");
  const banners = normaliseBanners(await getJson(BANNERS_URL));
  if (banners.length < SEED.banners.length * 0.9) throw new Error("Banner list looks incomplete");
  return banners;
}

async function fetchCalendar(): Promise<CalendarBanner[]> {
  "use cache";
  cacheLife("hours");
  return (await getJson(CALENDAR_URL)).banners;
}

/** Artifact set names and bonuses by set id. */
export async function getArtifactSets(): Promise<Record<string, ArtifactSet>> {
  "use cache";
  cacheLife("hours");
  const sets: { id: number; name: string; affixList: Record<string, string> }[] = Object.values(
    (await getJson(`${ITEMS_URL}/reliquary`)).data.items,
  );
  return Object.fromEntries(
    sets.map((s) => [
      s.id,
      { name: s.name, effects: Object.values(s.affixList).map((text) => text.replaceAll("\\n", " ")) },
    ]),
  );
}

export async function getNameCards(): Promise<NameCard[]> {
  "use cache";
  cacheLife("hours");
  const cards: Omit<NameCard, "card">[] = Object.values((await getJson(`${ITEMS_URL}/namecard`)).data.items);
  return cards.map(({ id, name, type, icon }) => ({
    id,
    name,
    type,
    icon,
    card: `${icon.replace("Icon", "Pic")}_P`,
  }));
}

export async function getProfilePictures(): Promise<ProfilePictures> {
  "use cache";
  cacheLife("hours");
  const pictures: { Id: number; Icon: string; UnlockType: number; UnlockParameter: number }[] = await getJson(
    `${METADATA_URL}/ProfilePicture.json`,
  );
  const unlockedBy = (type: number) =>
    Object.fromEntries(pictures.flatMap((p) => (p.UnlockType === type ? [[p.UnlockParameter, p.Icon]] : [])));
  return {
    byId: Object.fromEntries(pictures.map((p) => [p.Id, p.Icon])),
    byCharacter: unlockedBy(2),
    byCostume: unlockedBy(3),
  };
}

/** Each source fails on its own, so one outage never takes down the rest of the catalogue. */
export async function getCatalog(): Promise<{ catalog: Catalog; complete: boolean }> {
  const [items, banners, calendar] = await Promise.allSettled([fetchItems(), fetchBanners(), fetchCalendar()]);
  for (const result of [items, banners, calendar]) {
    if (result.status === "rejected") console.warn("Catalogue source failed:", result.reason);
  }

  let bannerList = banners.status === "fulfilled" ? banners.value : SEED.banners;
  if (calendar.status === "fulfilled") {
    try {
      bannerList = mergeCalendar(bannerList, calendar.value);
    } catch (error) {
      console.warn("Calendar format changed:", error);
    }
  }

  const complete = items.status === "fulfilled" && banners.status === "fulfilled";
  return {
    catalog: {
      updatedAt: complete ? Date.now() : SEED.updatedAt,
      items: items.status === "fulfilled" ? items.value : SEED.items,
      banners: bannerList,
    },
    complete,
  };
}
