import type { CatalogIndex } from "./catalog";
import { POOLS } from "./pools";
import type { BannerType, Pool, Wish } from "./types";
import { toWish, type UigfEntry } from "./uigf";
import type { WishLink } from "./wish-link";

export interface ImportProgress {
  pool: Pool;
  count: number;
}

type LogEntry = UigfEntry & { uid: string; id: string };

const PAGE_SIZE = 20;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchPage(link: WishLink, type: BannerType, endId: string, signal: AbortSignal): Promise<LogEntry[]> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch("/api/wishes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...link, type, endId }),
      signal,
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body) return body.list;
    if (res.status !== 429 || attempt === 5) {
      throw new Error(body?.error ?? "The import server didn't respond. Try again in a minute.");
    }
    await wait(1500 * attempt);
  }
}

/**
 * Walks every pool from newest to oldest. A previous link import always ran to the end, so
 * reaching a page made up of its records means everything older is already saved.
 */
export async function importFromLink(
  link: WishLink,
  uid: string,
  index: CatalogIndex,
  existing: Wish[],
  onProgress: (progress: ImportProgress) => void,
  signal: AbortSignal,
): Promise<Wish[]> {
  const known = new Set(existing.filter((w) => w.source === "link").map((w) => w.id));
  const wishes: Wish[] = [];

  for (const pool of POOLS) {
    let endId = "0";
    onProgress({ pool: pool.id, count: wishes.length });
    for (;;) {
      const page = await fetchPage(link, pool.queryType, endId, signal);
      const stranger = page.find((entry) => entry.uid !== uid);
      if (stranger) {
        throw new Error(`This link belongs to UID ${stranger.uid}, not ${uid}. Switch accounts or add that UID first.`);
      }
      for (const entry of page) {
        const wish = toWish(entry, uid, index, "link");
        if (!wish) throw new Error(`HoYoverse returned a wish this site can't read (${entry.name}). Nothing was saved.`);
        wishes.push(wish);
      }
      onProgress({ pool: pool.id, count: wishes.length });
      // HoYoverse rejects bursts of requests.
      await wait(350);
      if (page.length < PAGE_SIZE || page.every((entry) => known.has(entry.id))) break;
      endId = page[page.length - 1].id;
    }
  }
  return wishes;
}
