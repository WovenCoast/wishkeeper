"use client";

import type { CSSProperties } from "react";
import { bannerKey, bannerTitle } from "@/lib/catalog";
import { BANNER_NAMES, getPool, poolOf } from "@/lib/pools";
import type { Pull } from "@/lib/stats";
import { formatDate, momentToMs, msToWall } from "@/lib/time";
import type { Banner, Item } from "@/lib/types";
import type { GameVersion, Phase } from "@/lib/versions";
import { elementColor } from "./elements";
import { SplashArt } from "./splash-art";
import { useTracker } from "./tracker";
import { OutcomeTag, pityText, Portrait } from "./ui";

export interface Spend {
  pulls: number;
  fives: Pull[];
}

interface Props {
  spend: Map<string, Spend>;
  /** Hides banners you never pulled on. */
  mineOnly: boolean;
  now: number;
}

/** One game version, with its phases side by side in the order they ran. */
export function VersionBlock({ version, ...props }: Props & { version: GameVersion }) {
  const { tz } = useTracker();
  const pulls = version.phases.flatMap((p) => p.banners).reduce((sum, b) => sum + props.spend.get(bannerKey(b))!.pulls, 0);
  return (
    <section aria-labelledby={`version-${version.version}`}>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-4">
        <h3 id={`version-${version.version}`} className="text-4xl font-extrabold">
          <span className="sr-only">Version </span>
          {version.version}
        </h3>
        <p className="text-muted">
          {formatDate(msToWall(version.start, tz))} to {formatDate(msToWall(version.end, tz))}
        </p>
        {pulls > 0 && (
          <p className="ml-auto">
            <span className="font-semibold">{pulls.toLocaleString("en")}</span> pulls
          </p>
        )}
      </div>
      <ol className={`grid gap-x-5 gap-y-8 ${version.phases.length > 2 ? "lg:grid-cols-3" : "md:grid-cols-2"}`}>
        {version.phases.map((phase) => (
          <PhaseColumn key={phase.number} phase={phase} {...props} />
        ))}
      </ol>
    </section>
  );
}

function PhaseColumn({ phase, spend, mineOnly, now }: Props & { phase: Phase }) {
  const { index, tz } = useTracker();
  const days = (ms: number) => formatDate(msToWall(ms, tz)).replace(/ \d+$/, "");
  const running = phase.start <= now && now <= phase.end;
  const shown = phase.banners.filter((b) => !mineOnly || spend.get(bannerKey(b))!.pulls > 0);
  const characters = shown.filter((b) => poolOf(b.type) === "character");
  const others = shown.filter((b) => poolOf(b.type) !== "character");
  // Both character banners in a phase boost the same 4★s.
  const fours = [...new Set(characters.flatMap((b) => b.four))].flatMap((id) => index.byId.get(id) ?? []);
  // Version 1.3 is the only one whose banners didn't all change over together.
  const staggered = new Set(phase.banners.map((b) => b.start.wall + b.end.wall)).size > 1;

  return (
    <li className="reveal flex flex-col gap-3">
      <div>
        <div className="mb-2 flex items-center" aria-hidden>
          <span className={`size-3 rounded-full ${running ? "bg-mark" : "border-2 border-mark"}`} />
          <span className="h-0.5 flex-1 bg-line" />
        </div>
        <h4 className="flex justify-between gap-3">
          <span className="font-semibold">Phase {phase.number}</span>
          <span className="font-sans font-normal text-muted">
            {running ? "Running now" : `${days(phase.start)} to ${days(phase.end)}`}
          </span>
        </h4>
      </div>
      {shown.length === 0 && <p className="text-muted">You didn&apos;t pull in this phase.</p>}
      {characters.length > 0 && (
        <ul className="flex gap-2.5">
          {characters.map((b) => (
            <Poster
              key={bannerKey(b)}
              banner={b}
              mine={spend.get(bannerKey(b))!.pulls > 0}
              dates={staggered ? `${days(momentToMs(b.start, tz))} to ${days(momentToMs(b.end, tz))}` : undefined}
            />
          ))}
        </ul>
      )}
      {fours.length > 0 && <IconRow label="4★ rate-up" items={fours} />}
      {others.map((b) => (
        <IconRow
          key={bannerKey(b)}
          label={b.type === "302" ? "Weapons" : "Chronicled"}
          items={b.five.flatMap((id) => index.byId.get(id) ?? [])}
          named={b.five.length <= 2}
        />
      ))}
      <YourPulls banners={shown} spend={spend} />
    </li>
  );
}

/** A character banner as a picture of who's on it. */
export function Poster({
  banner,
  mine,
  dates,
  large = false,
}: {
  banner: Banner;
  mine: boolean;
  /** Shown instead of the banner's name when it didn't run for the whole phase. */
  dates?: string;
  large?: boolean;
}) {
  const { index } = useTracker();
  const item = index.byId.get(banner.five[0]);
  return (
    <li
      className={`poster ${large ? "poster-large" : ""}`}
      data-mine={mine || undefined}
      style={{ "--element": elementColor(item?.element) } as CSSProperties}
    >
      {item && <SplashArt item={item} className="poster-art" sizes={large ? "828px" : "384px"} eager={large} />}
      <span className="relative mt-auto">
        <span className="block text-lg leading-tight font-bold">
          {bannerTitle(banner, index)}
        </span>
        <span className="block text-sm text-white/80">{dates ?? banner.name}</span>
      </span>
    </li>
  );
}

export function IconRow({ label, items, named = false }: { label: string; items: Item[]; named?: boolean }) {
  if (items.length === 0) return null;
  return (
    <div className="flex items-center gap-3">
      <p className="w-20 shrink-0 text-sm text-muted">{label}</p>
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-2" title={i.name}>
            <Portrait item={i} name={i.name} rarity={i.rarity} size={34} />
            <span className={named ? "text-sm leading-tight" : "sr-only"}>{i.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function YourPulls({ banners, spend }: { banners: Banner[]; spend: Map<string, Spend> }) {
  const pulled = banners.filter((b) => spend.get(bannerKey(b))!.pulls > 0);
  if (pulled.length === 0) return null;
  return (
    <ul className="panel mt-auto divide-y divide-line px-4">
      {pulled.map((b) => {
        const { pulls, fives } = spend.get(bannerKey(b))!;
        return (
          <li key={bannerKey(b)} className="py-3">
            <p className="flex justify-between gap-3">
              <span>{BANNER_NAMES[b.type]}</span>
              <span>
                <span className="font-semibold">{pulls}</span> {pulls === 1 ? "pull" : "pulls"}
              </span>
            </p>
            {fives.map((f) => (
              <p key={f.wish.id} className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <Portrait item={f.item} name={f.name} rarity={5} size={32} />
                <span className="font-semibold">{f.name}</span>
                <span className="text-muted">at pity {pityText(f)}</span>
                <OutcomeTag outcome={f.outcome} roll={getPool(poolOf(b.type)).roll} />
              </p>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
