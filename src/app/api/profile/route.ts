import type { NextRequest } from "next/server";
import { serverFromUid } from "@/lib/servers";

const UNAVAILABLE = "Profile lookup is unavailable right now. You can still add the account.";
const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Looks up the public in-game profile for a UID through Enka.Network. */
export async function GET(request: NextRequest) {
  const uid = request.nextUrl.searchParams.get("uid") ?? "";
  if (!serverFromUid(uid)) return fail(400, "That isn't a valid UID.");

  try {
    const res = await fetch(`https://enka.network/api/uid/${uid}/?info`, {
      headers: { "User-Agent": "wishkeeper/1.0" },
      signal: AbortSignal.timeout(10_000),
      next: { revalidate: 300 },
    });
    if (res.status === 404) return fail(404, "No player has this UID.");
    if (!res.ok) return fail(502, UNAVAILABLE);
    const { playerInfo } = await res.json();
    return Response.json({ nickname: playerInfo?.nickname ?? "", level: playerInfo?.level ?? null });
  } catch {
    return fail(502, UNAVAILABLE);
  }
}
