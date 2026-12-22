import { findItem, type CatalogIndex } from "./catalog";
import { getPool, isBannerType, poolOf } from "./pools";
import { getServer } from "./servers";
import { msToWall, wallToMs } from "./time";
import type { Account, Rarity, Wish } from "./types";

export interface UigfEntry {
  uigf_gacha_type?: string;
  gacha_type?: string;
  item_id?: string | number;
  name?: string;
  item_type?: string;
  rank_type?: string | number;
  time?: string;
  id?: string | number;
}

interface UigfAccount {
  uid: string | number;
  timezone?: number;
  list: UigfEntry[];
}

export interface ParsedFile {
  wishes: Wish[];
  skipped: number;
}

/** Turns one record from HoYoverse or a UIGF file into a Wish, or null if it's unusable. */
export function toWish(entry: UigfEntry, uid: string, index: CatalogIndex, source: "link" | "file"): Wish | null {
  const type = String(entry.gacha_type || entry.uigf_gacha_type);
  const id = String(entry.id ?? "");
  const time = String(entry.time ?? "");
  if (!isBannerType(type) || !/^\d+$/.test(id) || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(time)) return null;

  const item = findItem(index, String(entry.item_id ?? ""), entry.name ?? "");
  const rarity = Number(entry.rank_type || item?.rarity);
  const name = item?.name ?? entry.name;
  if (!name || (rarity !== 3 && rarity !== 4 && rarity !== 5)) return null;

  return {
    uid,
    id,
    type,
    itemId: item?.id ?? String(entry.item_id ?? ""),
    name,
    kind: item?.kind ?? (entry.item_type === "Weapon" || entry.item_type === "武器" ? "weapon" : "character"),
    rarity: rarity as Rarity,
    time,
    source,
  };
}

/** Reads UIGF v4 files and the older single-account v2 and v3 layout. */
export function parseUigf(data: unknown, account: Account, index: CatalogIndex): ParsedFile {
  const file = data as { info?: Record<string, unknown>; hk4e?: UigfAccount[]; list?: UigfEntry[] } | null;
  let accounts: UigfAccount[];
  if (Array.isArray(file?.hk4e)) {
    accounts = file.hk4e;
  } else if (Array.isArray(file?.list) && file.info?.uid) {
    accounts = [
      { uid: String(file.info.uid), timezone: file.info.region_time_zone as number | undefined, list: file.list },
    ];
  } else {
    throw new Error("This isn't a UIGF file. Export your history as UIGF JSON from the other tracker and try again.");
  }

  const match = accounts.find((a) => String(a.uid) === account.uid);
  if (!match || !Array.isArray(match.list)) {
    const found = accounts.map((a) => a.uid).join(", ") || "no accounts";
    throw new Error(`This file has no wishes for UID ${account.uid}. It contains ${found}.`);
  }

  const { tz } = getServer(account.server);
  const wishes: Wish[] = [];
  let skipped = 0;
  for (const entry of match.list) {
    const wish = toWish(entry, account.uid, index, "file");
    if (!wish) {
      skipped++;
      continue;
    }
    if (typeof match.timezone === "number" && match.timezone !== tz) {
      wish.time = msToWall(wallToMs(wish.time, match.timezone), tz);
    }
    wishes.push(wish);
  }
  return { wishes, skipped };
}

/** Manual entries have no HoYoverse record id, so the format can't carry them. */
export function toUigf(account: Account, wishes: Wish[], now: number) {
  return {
    info: {
      export_timestamp: Math.floor(now / 1000),
      export_app: "wishkeeper",
      export_app_version: "1.0.0",
      version: "v4.1",
    },
    hk4e: [
      {
        uid: account.uid,
        timezone: getServer(account.server).tz,
        lang: "en-us",
        list: wishes
          .filter((w) => w.source !== "manual" && w.itemId)
          .map((w) => ({
            uigf_gacha_type: getPool(poolOf(w.type)).queryType,
            gacha_type: w.type,
            item_id: w.itemId,
            count: "1",
            time: w.time,
            name: w.name,
            item_type: w.kind === "weapon" ? "Weapon" : "Character",
            rank_type: String(w.rarity),
            id: w.id,
          })),
      },
    ],
  };
}
