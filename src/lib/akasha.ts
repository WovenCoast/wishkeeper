/** A showcase build's place on one of Akasha's damage leaderboards. */
export interface Ranking {
  characterId: string;
  name: string;
  category: string;
  variant?: string;
  weapon?: string;
  damage: number;
  position: number;
  outOf: number;
}

interface AkashaEntry {
  uid?: string | number;
  characterId: number;
  name: string;
  calculations?: {
    fit?: {
      name: string;
      variant?: { displayName?: string } | null;
      weapon?: { name?: string };
      result: number;
      ranking?: number | string;
      outOf?: number;
    };
  };
}

/** The player's own rankings page. Akasha only serves it to browsers, so the player copies it across. */
export function rankingsUrl(uid: string): string {
  return `https://akasha.cv/api/getCalculationsForUser/${uid}`;
}

/** Reads the text of a player's rankings page, best placement first. */
export function parseRankings(text: string, uid: string): Ranking[] {
  let entries: AkashaEntry[] | undefined;
  try {
    entries = JSON.parse(text).data;
  } catch {
    // Handled below with the other wrong shapes.
  }
  if (!Array.isArray(entries)) throw new Error("That isn't the Akasha page. Copy everything on it, from { to }.");

  const stranger = entries.find((e) => String(e.uid) !== uid);
  if (stranger) throw new Error(`Those rankings belong to UID ${stranger.uid}, not ${uid}.`);

  const rankings = entries.flatMap((e): Ranking[] => {
    const fit = e.calculations?.fit;
    // Large leaderboards report approximate places, such as "~1200".
    const position = Number(String(fit?.ranking ?? "").replace(/\D/g, ""));
    if (!fit || !position || !fit.outOf) return [];
    return [
      {
        characterId: String(e.characterId),
        name: e.name,
        category: fit.name,
        variant: fit.variant?.displayName || undefined,
        weapon: fit.weapon?.name,
        damage: Math.round(fit.result),
        position,
        outOf: fit.outOf,
      },
    ];
  });
  if (rankings.length === 0) {
    throw new Error("Akasha has no rankings for this UID yet. Open your Akasha profile, let it load, then try again.");
  }
  return rankings.sort((a, b) => a.position / a.outOf - b.position / b.outOf);
}

export function topPercent({ position, outOf }: Ranking): string {
  const share = (position / outOf) * 100;
  if (share < 0.01) return "Top 0.01%";
  return `Top ${share < 1 ? share.toFixed(2) : Math.ceil(share)}%`;
}
