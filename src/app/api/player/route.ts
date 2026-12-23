import type { NextRequest } from "next/server";
import { getArtifactSets, getNameCards, getProfilePictures } from "@/lib/catalog-server";
import { toProfile } from "@/lib/player";
import { serverFromUid } from "@/lib/servers";

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Reads a UID's public profile and showcase from Enka.Network. */
export async function GET(request: NextRequest) {
  const uid = request.nextUrl.searchParams.get("uid") ?? "";
  if (!serverFromUid(uid)) return fail(400, "That isn't a valid UID.");

  try {
    const [res, artifactSets, nameCards, pictures] = await Promise.all([
      fetch(`https://enka.network/api/uid/${uid}/`, {
        headers: { "User-Agent": "wishkeeper/1.0" },
        signal: AbortSignal.timeout(15_000),
        next: { revalidate: 120 },
      }),
      getArtifactSets().catch(() => ({})),
      getNameCards().then(
        (cards) => Object.fromEntries(cards.map((c) => [c.id, c.card])),
        () => ({}),
      ),
      getProfilePictures().catch(() => ({ byId: {}, byCharacter: {}, byCostume: {} })),
    ]);
    if (res.status === 404) return fail(404, "No player has this UID.");
    if (res.status === 424) return fail(503, "Enka is catching up with a game update. Try again in a few hours.");
    if (res.status === 429) return fail(429, "Too many lookups right now. Try again in a minute.");
    if (!res.ok) throw new Error(`Enka returned ${res.status}`);
    return Response.json(toProfile(uid, await res.json(), { artifactSets, nameCards, pictures }, Date.now()));
  } catch (error) {
    console.warn("Player lookup failed:", error);
    return fail(502, "Enka isn't responding, so this profile can't be read. Try again in a few minutes.");
  }
}
