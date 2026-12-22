"use client";

import { useState, type CSSProperties } from "react";
import { findCharacter } from "@/lib/catalog";
import { bestBuild, setPieces, totalCritValue, type PlayerBuild, type PlayerProfile } from "@/lib/player";
import { getPool, poolOf } from "@/lib/pools";
import type { ItemSummary } from "@/lib/stats";
import { formatDate, msToWall } from "@/lib/time";
import type { Item } from "@/lib/types";
import { ArtifactCard, Stars } from "./artifact-card";
import { elementColor } from "./elements";
import { SplashArt } from "./splash-art";
import { useTracker } from "./tracker";
import { iconUrl, OutcomeTag, pityText } from "./ui";

const tint = (item: Item) => ({ "--element": elementColor(item.element) }) as CSSProperties;
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
const number = (value: number) => Math.round(value).toLocaleString("en");

/** Builds lined up like the results of a ten-pull. Picking one opens it on the stage below. */
export function BuildShowcase({
  profile,
  rankedFirst,
  collection,
}: {
  profile: PlayerProfile;
  rankedFirst?: string;
  collection: Map<string, ItemSummary>;
}) {
  const { index } = useTracker();
  const [picked, setPicked] = useState<string>();
  const { builds } = profile;
  const build = builds.find((b) => b.characterId === (picked ?? rankedFirst)) ?? bestBuild(builds) ?? builds[0];
  const item = findCharacter(index, build.characterId);

  return (
    <div>
      <ul className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pt-2 pb-4 sm:mx-0 sm:px-0">
        {builds.map((b, i) => {
          const character = findCharacter(index, b.characterId);
          return (
            <li
              key={b.characterId}
              className="wish-slot max-w-32 min-w-18 flex-1"
              style={{ ...tint(character), animationDelay: `${i * 45}ms` }}
            >
              <button
                type="button"
                aria-pressed={b === build}
                aria-label={`${character.name}, level ${b.level}, constellation ${b.constellation}`}
                onClick={() => setPicked(b.characterId)}
                className={`wish-card ${b.inShowcase ? "" : "opacity-60"}`}
              >
                <span className="wish-face">
                  <SplashArt item={character} className="wish-art" sizes="560px" eager />
                  <span className="relative mt-auto flex flex-col items-center gap-1 px-1 pb-5 text-center text-white">
                    <span className="line-clamp-2 text-xs leading-tight font-semibold">{character.name}</span>
                    <Stars count={character.rarity} className="size-2.5" />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Stage key={build.characterId} build={build} item={item} wished={collection.get(item.name)} />
      <Equipment build={build} name={item.name} effects={profile.setEffects} />
    </div>
  );
}

function Stage({ build, item, wished }: { build: PlayerBuild; item: Item; wished?: ItemSummary }) {
  const { index, tz } = useTracker();
  const { stats } = build;
  const weapon = build.weapon && index.byId.get(build.weapon.id);
  const rows: [string, string][] = [
    ["Max HP", number(stats.hp)],
    ["ATK", number(stats.atk)],
    ["DEF", number(stats.def)],
    ["Elemental Mastery", number(stats.mastery)],
    ["CRIT Rate", percent(stats.critRate)],
    ["CRIT DMG", percent(stats.critDamage)],
    ["Energy Recharge", percent(stats.recharge)],
  ];
  if (stats.bonus) rows.push([`${stats.bonus.name} Bonus`, percent(stats.bonus.value)]);

  return (
    <article className="stage enter panel" style={tint(item)}>
      <SplashArt item={item} className="stage-art" sizes="(min-width: 1024px) 1200px, 760px" eager />
      <Constellation level={build.constellation} />
      <div className="stage-info">
        <div>
          <h3 className="text-4xl leading-tight font-extrabold">{item.name}</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <Stars count={item.rarity} className="size-4" />
            <span className="font-semibold">Level {build.level}</span>
            {build.friendship !== undefined && <span>Friendship {build.friendship}</span>}
          </div>
          {!build.inShowcase && (
            <p className="mt-1 text-sm text-muted">Last seen in your showcase {formatDate(msToWall(build.seenAt, tz))}</p>
          )}
        </div>

        {build.weapon && (
          <div className="flex items-center gap-4">
            <span className="item-tile" data-rarity={weapon?.rarity ?? 4}>
              {weapon && (
                // eslint-disable-next-line @next/next/no-img-element -- small remote icon, already sized
                <img key={weapon.icon} src={iconUrl(weapon.icon)} alt="" width={76} height={76} />
              )}
              <span className="item-tile-level">Lv. {build.weapon.level}</span>
            </span>
            <div className="min-w-0">
              <p className="leading-snug font-semibold">{weapon?.name ?? "Unknown weapon"}</p>
              <p className="mb-1 text-sm text-muted">Refinement {build.weapon.refinement}</p>
              {weapon && <Stars count={weapon.rarity} className="size-3" />}
            </div>
          </div>
        )}

        <dl className="stage-stats">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {build.talents && (
          <dl className="flex gap-6">
            {["Attack", "Skill", "Burst"].map((label, i) => (
              <div key={label} className="flex flex-col-reverse items-center gap-1">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="talent">{build.talents![i]}</dd>
              </div>
            ))}
          </dl>
        )}

        {wished && (
          <div>
            <p className="mb-1 text-sm text-muted">From your wishes</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {wished.pulls.map((p) => (
                <li key={p.wish.id} className="flex items-baseline gap-2">
                  <span className="font-semibold tabular-nums">Pity {pityText(p)}</span>
                  <OutcomeTag outcome={p.outcome} roll={getPool(poolOf(p.wish.type)).roll} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </article>
  );
}

/** Where each constellation level sits on the star chart, bottom to top. */
const STARS: [number, number][] = [
  [34, 372],
  [66, 306],
  [26, 244],
  [58, 178],
  [22, 112],
  [54, 44],
];

/** The six constellation levels as a star chart, joined up as far as they're unlocked. */
function Constellation({ level }: { level: number }) {
  return (
    <svg viewBox="0 0 88 416" className="constellation" role="img" aria-label={`Constellation ${level} of 6`}>
      <polyline points={STARS.join(" ")} className="constellation-line" />
      {level > 1 && (
        <polyline points={STARS.slice(0, level).join(" ")} className="constellation-line" data-lit pathLength={1} />
      )}
      {STARS.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`} className="constellation-star" data-lit={i < level || undefined}>
          <circle r="15" />
          {i < level ? (
            <path d="M0-9C.8-3.800 3.800-.8 9 0 3.800.8.8 3.800 0 9-.8 3.800-3.800.8-9 0-3.800-.8-.8-3.800 0-9Z" />
          ) : (
            <path d="M-4-1h8v6h-8zM-2.500-1v-2a2.500 2.500 0 0 1 5 0v2" className="constellation-lock" />
          )}
        </g>
      ))}
    </svg>
  );
}

function Equipment({
  build,
  name,
  effects = {},
}: {
  build: PlayerBuild;
  name: string;
  effects?: Record<string, string[]>;
}) {
  const { artifacts } = build;
  const sets = setPieces(artifacts);
  if (artifacts.length === 0) return <p className="mt-5 text-muted">{name} has no artifacts equipped.</p>;

  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <h3 className="text-lg font-bold">{name}&apos;s artifacts</h3>
        <p className="text-muted">
          <span className="font-semibold text-fg">{totalCritValue(artifacts).toFixed(1)}</span> total crit value
        </p>
      </div>
      <ul className="artifact-row reveal">
        {artifacts.map((a) => (
          <ArtifactCard key={a.slot} artifact={a} />
        ))}
      </ul>
      {sets.length > 0 && (
        <ul className="mt-3 grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
          {sets.map((s) => (
            <li key={s.name} className="set-bonus">
              <p className="font-semibold">
                {s.name} ({s.count})
              </p>
              {effects[s.name]?.slice(0, s.count >= 4 ? 2 : 1).map((text, i) => (
                <p key={i} className="mt-1 text-sm">
                  <span className="font-semibold">{i === 0 ? "2" : "4"}-piece set:</span> {text}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
