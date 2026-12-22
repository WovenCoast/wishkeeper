import type { BannerMoment } from "./types";

const HOUR = 3_600_000;

/** Converts a wall-clock string in the given UTC offset to epoch milliseconds. */
export function wallToMs(wall: string, tz: number): number {
  const [y, mo, d, h = 0, mi = 0, s = 0] = wall.split(/\D+/).map(Number);
  return Date.UTC(y, mo - 1, d, h, mi, s) - tz * HOUR;
}

/** Formats an instant as "YYYY-MM-DD HH:mm:ss" in the given UTC offset. */
export function msToWall(ms: number, tz: number): string {
  return new Date(ms + tz * HOUR).toISOString().slice(0, 19).replace("T", " ");
}

export function momentToMs(moment: BannerMoment, serverTz: number): number {
  return wallToMs(moment.wall, moment.global ? 8 : serverTz);
}

export function formatDate(wall: string): string {
  const [y, m, d] = wall.split(/\D+/).map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatDuration(ms: number): string {
  const hours = Math.max(0, Math.floor(ms / HOUR));
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  return hours > 0 ? `${hours}h` : "under 1h";
}
