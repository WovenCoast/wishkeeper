import type { ServerId } from "./types";

export interface Server {
  id: ServerId;
  name: string;
  /** Fixed offset from UTC in hours. Game servers do not observe daylight saving. */
  tz: number;
  prefixes: string[];
}

export const SERVERS: Server[] = [
  { id: "os_usa", name: "America", tz: -5, prefixes: ["6"] },
  { id: "os_euro", name: "Europe", tz: 1, prefixes: ["7"] },
  { id: "os_asia", name: "Asia", tz: 8, prefixes: ["8", "18"] },
  { id: "os_cht", name: "TW, HK, MO", tz: 8, prefixes: ["9"] },
  { id: "cn_gf01", name: "China (Celestia)", tz: 8, prefixes: ["1", "2", "3"] },
  { id: "cn_qd01", name: "China (Irminsul)", tz: 8, prefixes: ["5"] },
];

export function getServer(id: ServerId): Server {
  return SERVERS.find((s) => s.id === id)!;
}

/** The leading digits of a UID, minus the last eight, identify its server. */
export function serverFromUid(uid: string): Server | undefined {
  if (!/^\d{9,10}$/.test(uid)) return undefined;
  const prefix = uid.slice(0, -8);
  return SERVERS.find((s) => s.prefixes.includes(prefix));
}
