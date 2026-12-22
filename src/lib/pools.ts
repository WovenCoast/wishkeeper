import type { BannerType, Pool } from "./types";

export interface PoolInfo {
  id: Pool;
  name: string;
  /** The type HoYoverse expects when asking for this pool's history. */
  queryType: BannerType;
  hardPity: number;
  /** Community-measured pull where the 5★ rate starts climbing. */
  softPity?: number;
  /** Average pulls per 5★ implied by the published consolidated rate. */
  expectedPity?: number;
  /** Label for the featured-item roll, when the pool has one. */
  roll?: string;
}

export const POOLS: PoolInfo[] = [
  { id: "character", name: "Character", queryType: "301", hardPity: 90, softPity: 74, expectedPity: 62.5, roll: "50/50" },
  { id: "weapon", name: "Weapon", queryType: "302", hardPity: 80, softPity: 63, expectedPity: 54.1, roll: "75/25" },
  { id: "standard", name: "Standard", queryType: "200", hardPity: 90, softPity: 74, expectedPity: 62.5 },
  { id: "chronicled", name: "Chronicled", queryType: "500", hardPity: 90, softPity: 74, expectedPity: 62.5 },
  { id: "beginner", name: "Beginner", queryType: "100", hardPity: 90 },
];

export function getPool(id: Pool): PoolInfo {
  return POOLS.find((p) => p.id === id)!;
}

export function poolOf(type: BannerType): Pool {
  switch (type) {
    case "301":
    case "400":
      return "character";
    case "302":
      return "weapon";
    case "500":
      return "chronicled";
    case "100":
      return "beginner";
    case "200":
      return "standard";
  }
}

export const BANNER_NAMES: Record<BannerType, string> = {
  "301": "Character event",
  "400": "Character event 2",
  "302": "Weapon event",
  "500": "Chronicled",
  "200": "Standard",
  "100": "Beginner",
};

export function isBannerType(value: unknown): value is BannerType {
  return typeof value === "string" && Object.hasOwn(BANNER_NAMES, value);
}
