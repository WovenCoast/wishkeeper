import { momentToMs } from "./time";
import type { Banner, BannerType } from "./types";

export interface Phase {
  number: number;
  start: number;
  end: number;
  banners: Banner[];
}

export interface GameVersion {
  version: string;
  start: number;
  end: number;
  phases: Phase[];
}

const TYPE_ORDER: BannerType[] = ["301", "400", "302", "500"];

function groupBy<K, T>(list: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of list) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

/** Sorts banners into game versions, newest first, and each version into its phases. */
export function groupByVersion(banners: Banner[], tz: number): GameVersion[] {
  const span = (list: Banner[]) => ({
    start: Math.min(...list.map((b) => momentToMs(b.start, tz))),
    end: Math.max(...list.map((b) => momentToMs(b.end, tz))),
  });
  return [...groupBy(banners, (b) => b.version)]
    .map(([version, all]) => ({
      version,
      ...span(all),
      // Banner lists saved before phases were recorded: only a first phase opens worldwide at once.
      phases: [...groupBy(all, (b) => b.phase ?? (b.start.global ? 1 : 2))]
        .map(([number, list]) => ({
          number,
          ...span(list),
          banners: list.sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type)),
        }))
        .sort((a, b) => a.number - b.number),
    }))
    .sort((a, b) => b.start - a.start);
}
