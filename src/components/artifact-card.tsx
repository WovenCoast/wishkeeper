import type { Artifact, ArtifactStat } from "@/lib/player";
import type { Item } from "@/lib/types";
import { iconUrl, Star } from "./ui";

/** The game's names for each slot. */
const SLOT_NAMES: Record<string, string> = {
  Flower: "Flower of Life",
  Plume: "Plume of Death",
  Sands: "Sands of Eon",
  Goblet: "Goblet of Eonothem",
  Circlet: "Circlet of Logos",
};

function statValue({ value, percent }: ArtifactStat): string {
  return percent ? `${value.toFixed(1)}%` : Math.round(value).toLocaleString("en");
}

export function Stars({ count, className = "size-3.5" }: { count: number; className?: string }) {
  return (
    <span className="flex gap-0.5 text-(--star)" role="img" aria-label={`${count} stars`}>
      {Array.from({ length: count }, (_, i) => (
        <Star key={i} className={className} />
      ))}
    </span>
  );
}

/** An artifact laid out like its card in the game. Its colours stay the same in both themes. */
export function ArtifactCard({ artifact, owner }: { artifact: Artifact; owner?: { name: string; item?: Item } }) {
  // Profiles saved before rarity was recorded are nearly all 5★ pieces.
  const rarity = artifact.rarity ?? 5;
  return (
    <li className="artifact" data-rarity={rarity}>
      <p className="artifact-title" title={artifact.set}>
        {artifact.set}
      </p>
      <div className="artifact-hero">
        {/* eslint-disable-next-line @next/next/no-img-element -- small remote icon, already sized */}
        <img src={iconUrl(`reliquary/${artifact.icon}`)} alt="" width={112} height={112} loading="lazy" />
        <p className="text-sm">{SLOT_NAMES[artifact.slot] ?? artifact.slot}</p>
        <p className="mt-auto text-sm text-white/75">{artifact.mainStat.name}</p>
        <p className="mb-1.5 text-3xl leading-none font-semibold">{statValue(artifact.mainStat)}</p>
        <Stars count={rarity} />
      </div>
      <div className="artifact-body">
        <p className="mb-2 flex items-center justify-between text-sm">
          <span className="rounded-sm bg-[#39424f] px-1.5 font-semibold text-white">+{artifact.level}</span>
          <span>Crit value {artifact.critValue.toFixed(1)}</span>
        </p>
        <ul>
          {artifact.substats.map((s) => (
            <li key={s.name + s.percent}>
              <span aria-hidden>· </span>
              {s.name}
              <span className="font-semibold">+{statValue(s)}</span>
            </li>
          ))}
        </ul>
      </div>
      {owner && (
        <p className="artifact-owner">
          {owner.item && (
            // eslint-disable-next-line @next/next/no-img-element -- small remote icon, already sized
            <img src={iconUrl(owner.item.icon)} alt="" width={26} height={26} loading="lazy" className="rounded-full" />
          )}
          <span className="truncate">Equipped: {owner.name}</span>
        </p>
      )}
    </li>
  );
}
