/** Banner ids used by HoYoverse. 400 is the second character banner and shares pity with 301. */
export type BannerType = "100" | "200" | "301" | "302" | "400" | "500";

/** Banners that share one pity counter. */
export type Pool = "character" | "weapon" | "standard" | "chronicled" | "beginner";

export type ItemKind = "character" | "weapon";
export type Rarity = 3 | 4 | 5;

export interface Item {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: number;
  icon: string;
  element?: string;
}

export interface BannerMoment {
  /** Wall-clock time, "YYYY-MM-DDTHH:mm:ss". */
  wall: string;
  /** True when the moment is the same instant worldwide (version launches), given in UTC+8. */
  global: boolean;
}

export interface Banner {
  name: string;
  version: string;
  /** Which half of the version it ran in: 1 or 2, and 3 once in version 1.3. */
  phase?: number;
  type: BannerType;
  start: BannerMoment;
  end: BannerMoment;
  five: string[];
  four: string[];
}

export interface Catalog {
  updatedAt: number;
  items: Item[];
  banners: Banner[];
}

export type FiveStarResult = "won" | "lost" | "guaranteed" | "radiance";

export interface Wish {
  uid: string;
  id: string;
  type: BannerType;
  /** Empty for untracked pulls. */
  itemId: string;
  name: string;
  kind: ItemKind;
  rarity: Rarity;
  /** Server-local time exactly as the game reports it, "YYYY-MM-DD HH:mm:ss". */
  time: string;
  source: "link" | "file" | "manual";
  /** Manual entries only: the pity the player says this item came at. */
  pity?: number;
  /** Manual entries only: overrides the detected 50/50 result. */
  result?: FiveStarResult;
  /** Manual entries only: a block of this many 3★ pulls in a row. */
  untracked?: number;
  /** Manual entries only: true when the player left the date blank, so `time` is only for ordering and banner matching. */
  undated?: boolean;
}

export type ServerId = "os_usa" | "os_euro" | "os_asia" | "os_cht" | "cn_gf01" | "cn_qd01";

/** Where the counters stood just before the first recorded pull. */
export interface StartingPoint {
  pity: number;
  guaranteed: boolean;
}

export interface Account {
  uid: string;
  server: ServerId;
  nickname: string;
  createdAt: number;
  lastImportAt?: number;
  sample?: boolean;
  start?: Partial<Record<Pool, StartingPoint>>;
  /** Art of a namecard picked for the site background, instead of the one worn in the game. */
  background?: string;
}

export interface NameCard {
  id: number;
  name: string;
  /** How it's earned: bond, battlePass, achievement, event, reputation or other. */
  type: string;
  /** Asset name of the small framed version. */
  icon: string;
  /** Asset name of the full art. */
  card: string;
}
