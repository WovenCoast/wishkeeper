"use client";

import { bannerKey } from "@/lib/catalog";
import { poolOf } from "@/lib/pools";
import { formatDate, formatDuration, msToWall } from "@/lib/time";
import type { Item } from "@/lib/types";
import type { Phase } from "@/lib/versions";
import { SplashArt } from "./splash-art";
import { useTracker } from "./tracker";
import { Star } from "./ui";
import { IconRow, Poster, YourPulls, type Spend } from "./version-block";

/** The banners running right now, set apart from past ones in a container of their own. */
export function CurrentPhase({
  version,
  phase,
  spend,
  now,
}: {
  version: string;
  phase: Phase;
  spend: Map<string, Spend>;
  now: number;
}) {
  const { index, tz } = useTracker();
  const itemsOf = (ids: string[]) => ids.flatMap((id) => index.byId.get(id) ?? []);
  const characters = phase.banners.filter((b) => poolOf(b.type) === "character");
  const weapons = phase.banners.filter((b) => b.type === "302");
  const chronicled = phase.banners.filter((b) => b.type === "500");
  const pulled = phase.banners.some((b) => spend.get(bannerKey(b))!.pulls > 0);

  return (
    <article className="live panel p-5 sm:p-7">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h3 className="flex items-baseline gap-3">
          <span className="text-6xl leading-none font-extrabold">
            <span className="sr-only">Version </span>
            {version}
          </span>
          <span className="text-xl font-bold">Phase {phase.number}</span>
        </h3>
        <p>
          <span className="text-3xl font-semibold">{formatDuration(phase.end - now)}</span>
          <span className="text-muted"> left</span>
        </p>
      </header>
      <Progress phase={phase} now={now} tz={tz} />

      <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {characters.map((b) => (
          <Poster key={bannerKey(b)} banner={b} mine={spend.get(bannerKey(b))!.pulls > 0} large />
        ))}
        {weapons.map((b) => (
          <WeaponPoster key={bannerKey(b)} items={itemsOf(b.five)} mine={spend.get(bannerKey(b))!.pulls > 0} />
        ))}
      </ul>

      <div className="mt-5 grid gap-x-8 gap-y-3 lg:grid-cols-2">
        <IconRow label="4★ rate-up" items={itemsOf([...new Set(characters.flatMap((b) => b.four))])} named />
        <IconRow label="4★ weapons" items={itemsOf(weapons.flatMap((b) => b.four))} />
        {chronicled.map((b) => (
          <IconRow key={bannerKey(b)} label="Chronicled" items={itemsOf(b.five)} />
        ))}
      </div>

      <div className="mt-6">
        {pulled ? (
          <YourPulls banners={phase.banners} spend={spend} />
        ) : (
          <p className="text-muted">You haven&apos;t pulled in this phase yet.</p>
        )}
      </div>
    </article>
  );
}

function Progress({ phase, now, tz }: { phase: Phase; now: number; tz: number }) {
  const done = `${Math.min(100, Math.max(0, ((now - phase.start) / (phase.end - phase.start)) * 100))}%`;
  const day = (ms: number) => formatDate(msToWall(ms, tz)).replace(/ \d+$/, "");
  return (
    <div>
      <div className="relative h-0.5 bg-line" aria-hidden>
        <span className="absolute inset-y-0 left-0 bg-mark" style={{ width: done }} />
        <Star className="absolute top-1/2 size-5 -translate-1/2 text-mark" style={{ left: done }} />
      </div>
      <p className="mt-3 flex justify-between text-sm text-muted">
        <span>Started {day(phase.start)}</span>
        <span>Ends {day(phase.end)}</span>
      </p>
    </div>
  );
}

function WeaponPoster({ items, mine }: { items: Item[]; mine: boolean }) {
  return (
    <li className="poster poster-large poster-weapons" data-mine={mine || undefined}>
      {items.slice(0, 2).map((item) => (
        <SplashArt key={item.id} item={item} className="poster-weapon" sizes="256px" eager />
      ))}
      <span className="relative mt-auto">
        <span className="block text-lg leading-tight font-bold">
          {items.map((i) => i.name).join(" and ") || "New weapons"}
        </span>
        <span className="block text-sm text-white/80">Weapon event</span>
      </span>
    </li>
  );
}
