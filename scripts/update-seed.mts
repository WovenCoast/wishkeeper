/** Refreshes the bundled catalogue used when the live data sources are down. */
import { mkdir, writeFile } from "node:fs/promises";
import { normaliseBanners, normaliseItems } from "../src/lib/catalog";

async function get(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

const [avatars, weapons, banners] = await Promise.all([
  get("https://gi.yatta.moe/api/v2/en/avatar"),
  get("https://gi.yatta.moe/api/v2/en/weapon"),
  get("https://raw.githubusercontent.com/DGP-Studio/Snap.Metadata/main/Genshin/EN/GachaEvent.json"),
]);

const catalog = {
  updatedAt: Date.now(),
  items: normaliseItems(Object.values(avatars.data.items), Object.values(weapons.data.items)),
  banners: normaliseBanners(banners),
};
const dir = new URL("../src/data/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL("catalog-seed.json", dir), JSON.stringify(catalog));
console.log(`Saved ${catalog.items.length} items and ${catalog.banners.length} banners.`);
