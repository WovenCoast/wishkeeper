"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { bannersAt, versionAt } from "@/lib/catalog";
import {
  chanceFraction,
  chanceWithin,
  chosenWeaponChanceWithin,
  expectedEarlyRate,
  expectedRemaining,
  featuredChanceWithin,
  luckierThan,
  rollLuckierThan,
} from "@/lib/odds";
import { getPool, POOLS, poolOf, type PoolInfo } from "@/lib/pools";
import { exactPities, type AccountStats, type PoolStats, type Pull } from "@/lib/stats";
import { formatDate, wallToMs } from "@/lib/time";
import type { Banner, Pool, Wish } from "@/lib/types";
import { elementColor } from "./elements";
import { PityTimeline } from "./pity-timeline";
import { RunGrid } from "./run-grid";
import { SplashArt } from "./splash-art";
import { useNow, useTracker } from "./tracker";
import { OutcomeIcon, OutcomeTag, outcomeFill, PageTitle, pityText, Portrait, Stat, Tabs } from "./ui";

const PRIMOGEMS_PER_WISH = 160;

export function Overview() {
  const { stats, wishes, account, index, tz } = useTracker();
  const [poolId, setPoolId] = useState<Pool>("character");
  const pool = getPool(poolId);
  const data = stats[poolId];

  if (wishes.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="mb-3 text-3xl font-extrabold">No wishes yet for {account.nickname || account.uid}</h1>
        <p className="mb-6 text-muted">
          Import them with your wish history link or a file from another tracker, or type in the pulls you remember.
        </p>
        <Link href="/add" className="btn btn-primary">
          Add wishes
        </Link>
      </div>
    );
  }

  const pools = POOLS.filter(
    (p) => p.id === "character" || p.id === "weapon" || p.id === "standard" || stats[p.id].total,
  );
  return (
    <>
      <PageTitle aside={<Tabs label="Banner type" options={pools} value={poolId} onChange={setPoolId} />}>
        Overview
      </PageTitle>
      {account.sample && (
        <p className="mb-6">
          You&apos;re looking at made-up sample wishes.{" "}
          <Link href="/settings#add-account" className="font-medium underline">
            Add your own account
          </Link>
        </p>
      )}
      <div key={poolId} className="enter space-y-12">
        <CurrentRun data={data} pool={pool} />
        <Totals data={data} pool={pool} />
        {data.fives.length > 0 && <PityTimeline data={data} pool={pool} />}
        {data.fives.length > 0 && <Highlights data={data} pool={pool} banners={index.catalog.banners} tz={tz} />}
        <div className="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <div className="space-y-12">
            <FiveStarLog data={data} pool={pool} banners={index.catalog.banners} tz={tz} />
            <SpendOverTime data={data} wishes={wishes} banners={index.catalog.banners} pool={pool} tz={tz} />
          </div>
          <aside className="space-y-10">
            <Luck data={data} pool={pool} />
            {pool.roll && <RollResults data={data} pool={pool} />}
            <PitySpread data={data} pool={pool} />
            <ElementSpread data={data} />
          </aside>
        </div>
        <AllBannersSpend stats={stats} />
      </div>
    </>
  );
}

function chancePercent(value: number): string {
  // Rounding up to 100% would promise a 5★ that isn't certain.
  if (value < 1 && value > 0.99) return ">99%";
  return `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;
}

function Chance({ value, compact = false }: { value: number; compact?: boolean }) {
  const frac = chanceFraction(value);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
      <span>{chancePercent(value)}</span>
      {frac && (
        <span className={compact ? "text-sm font-normal text-muted" : "text-base font-normal text-muted"}>
          ({frac})
        </span>
      )}
    </span>
  );
}

function CurrentRun({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const now = useNow();
  const [savedText, setSavedText] = useState("10");
  const left = Math.max(1, pool.hardPity - data.pity);
  const expected = pool.expectedPity ? Math.round(expectedRemaining(data.pity, pool.id)) : undefined;
  const latest = data.fives.at(-1);

  const liveFatePoints =
    pool.id === "weapon" && data.weaponBannerFate && now <= data.weaponBannerFate.endMs
      ? data.weaponBannerFate.points
      : 0;

  let next: string | undefined;
  if (pool.id === "character") {
    const rad = data.radiance ?? 1;
    const radText =
      rad >= 3
        ? "Capturing Radiance guaranteed (3/3)"
        : rad === 2
          ? "Capturing Radiance 2/3 (elevated chance)"
          : `Capturing Radiance ${rad}/3`;
    if (data.guaranteed === undefined) next = `Not known yet if guaranteed · ${radText}`;
    else if (data.guaranteed) next = `Guaranteed to be featured · ${radText}`;
    else if (rad >= 3) next = radText;
    else next = `Decided by a 50/50 · ${radText}`;
  } else if (pool.id === "weapon") {
    if (liveFatePoints >= 1) {
      next = "Fate Points 1/1 · Next 5★ is your chosen weapon";
    } else if (data.guaranteed === true) {
      next = "Guaranteed featured (50/50 between the two) · Fate Points 0/1";
    } else if (data.guaranteed === false) {
      next = "75/25 featured (37.5% each) · Fate Points 0/1";
    } else {
      next = "Not known yet if featured is guaranteed · Fate Points 0/1";
    }
  } else if (pool.roll !== undefined) {
    next =
      data.guaranteed === undefined
        ? "Not known yet if it's guaranteed"
        : data.guaranteed
          ? "Guaranteed to be featured"
          : `Decided by a ${pool.roll}`;
  }

  const saved = Math.max(0, Math.min(1000, Math.floor(Number(savedText) || 0)));
  const anyOdds = saved > 0 ? chanceWithin(saved, data.pity, pool.id) : 0;
  const featuredOdds =
    saved > 0 && pool.roll
      ? featuredChanceWithin(saved, data.pity, data.guaranteed === true, pool.id, {
          radiance: data.radiance,
          fatePoints: liveFatePoints,
        })
      : undefined;
  const chosenWeaponOdds =
    saved > 0 && pool.id === "weapon"
      ? chosenWeaponChanceWithin(saved, data.pity, data.guaranteed === true, liveFatePoints, 1)
      : undefined;

  return (
    <section className="hero panel relative overflow-hidden">
      {latest?.item && (
        <SplashArt
          item={latest.item}
          className="splash"
          sizes={latest.item.kind === "character" ? "(min-width: 768px) 1000px, 800px" : "300px"}
          eager
        />
      )}
      <div className="relative p-5 pt-56 sm:px-7 sm:pb-7 md:pt-7">
        <h2 className="text-lg font-bold">Current pity</h2>
        <p className="mb-5 flex items-baseline gap-3">
          <span className="text-7xl font-semibold tracking-tight">{data.pity}</span>
          <span className="text-lg text-muted">of {pool.hardPity}</span>
        </p>
        <div className="flex flex-wrap items-start gap-x-10 gap-y-6">
          <RunGrid run={data.run} pool={pool} />
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-1 sm:pt-0.5">
            <Stat label="5★ on the next pull" value={<Chance value={chanceWithin(1, data.pity, pool.id)} />} />
            <Stat label="5★ within 10 pulls" value={<Chance value={chanceWithin(10, data.pity, pool.id)} />} />
            {expected !== undefined && (
              <Stat
                label="Expected pulls left"
                value={`~${expected} ${expected === 1 ? "pull" : "pulls"}`}
                note={`~${(expected * PRIMOGEMS_PER_WISH).toLocaleString("en")} primogems`}
              />
            )}
            <Stat label="5★ certain within" value={`${left} ${left === 1 ? "pull" : "pulls"}`} note={next} />
          </dl>
        </div>
        <details className="mt-5 max-w-md border-t border-line pt-3 text-sm">
          <summary className="w-fit list-none text-muted underline decoration-dotted underline-offset-4 hover:text-fg">
            Check odds with saved pulls
          </summary>
          <div className="mt-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor={`saved-pulls-${pool.id}`} className="text-muted">
                Pulls saved
              </label>
              <input
                id={`saved-pulls-${pool.id}`}
                type="number"
                min={1}
                max={1000}
                inputMode="numeric"
                className="dud-count w-20!"
                value={savedText}
                onChange={(e) => setSavedText(e.target.value)}
              />
              {saved > 0 && (
                <span className="text-muted tabular-nums">
                  ({(saved * PRIMOGEMS_PER_WISH).toLocaleString("en")} primogems)
                </span>
              )}
            </div>
            {saved > 0 && (
              <p className="flex flex-wrap gap-x-5 gap-y-1">
                <span>
                  <span className="text-muted">Any 5★ </span>
                  <span className="font-semibold">
                    <Chance value={anyOdds} compact />
                  </span>
                </span>
                {featuredOdds !== undefined && (
                  <span>
                    <span className="text-muted">
                      {pool.id === "weapon" ? "Either featured" : "Featured 5★"}
                      {data.guaranteed === undefined && liveFatePoints === 0 ? ` (if ${pool.roll})` : ""}{" "}
                    </span>
                    <span className="font-semibold">
                      <Chance value={featuredOdds} compact />
                    </span>
                  </span>
                )}
                {chosenWeaponOdds !== undefined && (
                  <span>
                    <span className="text-muted">Chosen weapon </span>
                    <span className="font-semibold">
                      <Chance value={chosenWeaponOdds} compact />
                    </span>
                  </span>
                )}
              </p>
            )}
          </div>
        </details>
      </div>
      {latest && (
        <p className="absolute top-3 right-3 rounded bg-surface px-3 py-2 text-sm md:top-auto md:right-4 md:bottom-4">
          <span className="text-muted">Last 5★ </span>
          <span className="font-semibold">{latest.name}</span>
          <span className="text-muted"> at </span>
          <span className="font-semibold tabular-nums">{pityText(latest)}</span>
        </p>
      )}
    </section>
  );
}

function Totals({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const difference =
    data.averagePity !== undefined && pool.expectedPity ? data.averagePity - pool.expectedPity : undefined;
  return (
    <dl
      className={`reveal grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 ${pool.roll ? "lg:grid-cols-6" : "lg:grid-cols-4"}`}
    >
      <Stat
        label="Total pulls"
        value={data.total.toLocaleString("en")}
        note={`${(data.total * PRIMOGEMS_PER_WISH).toLocaleString("en")} primogems`}
      />
      <Stat
        label="5★ pulled"
        value={data.fives.length}
        note={data.total ? `${((data.fives.length / data.total) * 100).toFixed(2)}% of pulls` : undefined}
      />
      <Stat
        label="Average 5★ pity"
        value={data.averagePity?.toFixed(1) ?? "–"}
        note={
          difference === undefined
            ? undefined
            : `${Math.abs(difference).toFixed(1)} ${difference < 0 ? "better" : "worse"} than expected`
        }
      />
      {pool.roll && (
        <Stat
          label="Per featured 5★"
          value={data.averageFeaturedPity?.toFixed(1) ?? "–"}
          note={
            data.averageFeaturedPity !== undefined
              ? `${Math.round(data.averageFeaturedPity * PRIMOGEMS_PER_WISH).toLocaleString("en")} primogems`
              : undefined
          }
        />
      )}
      {pool.roll && (
        <Stat
          label={`${pool.roll}s won`}
          value={data.winRate === undefined ? "–" : `${Math.round(data.winRate * 100)}%`}
          note={
            data.radianceCount > 0
              ? `${data.won} won (${data.radianceCount} radiance), ${data.lost} lost`
              : `${data.won} won, ${data.lost} lost`
          }
        />
      )}
      <Stat
        label="4★ pulled"
        value={data.fours.length}
        note={data.total ? `${((data.fours.length / data.total) * 100).toFixed(1)}% of pulls` : undefined}
      />
    </dl>
  );
}

function Highlights({
  data,
  pool,
  banners,
  tz,
}: {
  data: PoolStats;
  pool: PoolInfo;
  banners: Banner[];
  tz: number;
}) {
  const exact = data.fives.filter((p): p is Pull & { pity: number } => !p.atLeast && p.pity !== undefined);
  const earliest = exact.reduce<(Pull & { pity: number }) | undefined>(
    (best, p) => (!best || p.pity < best.pity ? p : best),
    undefined,
  );
  const deepest =
    exact.length >= 2
      ? exact.reduce<(Pull & { pity: number }) | undefined>(
          (worst, p) => (!worst || p.pity > worst.pity ? p : worst),
          undefined,
        )
      : undefined;

  const earlyCount = pool.softPity ? exact.filter((p) => p.pity < pool.softPity!).length : 0;
  const expectedEarly = expectedEarlyRate(pool.id);
  const backToBack = exact.filter((p) => p.pity <= 10);

  const losses = data.fives.filter((p) => p.outcome === "lost");
  const nemesis = useMemo(() => {
    if (!pool.roll || losses.length === 0) return undefined;
    const counts = new Map<string, { pull: Pull; count: number }>();
    for (const loss of losses) {
      const entry = counts.get(loss.name);
      if (entry) entry.count++;
      else counts.set(loss.name, { pull: loss, count: 1 });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count)[0];
  }, [losses, pool.roll]);

  const pullDetail = (pull: Pull & { pity: number }) => {
    const version = versionAt(banners, pull.wish, tz);
    return [`Pity ${pull.pity}`, version && `v${version}`, !pull.wish.undated && formatDate(pull.wish.time)]
      .filter(Boolean)
      .join(" · ");
  };

  const cards: React.ReactNode[] = [];
  if (earliest) {
    cards.push(<HighlightItem key="earliest" label="Luckiest 5★" pull={earliest} detail={pullDetail(earliest)} />);
  }
  if (deepest && deepest.wish.id !== earliest?.wish.id) {
    cards.push(<HighlightItem key="deepest" label="Deepest pity" pull={deepest} detail={pullDetail(deepest)} />);
  }
  if (pool.softPity && exact.length > 0) {
    const share = earlyCount / exact.length;
    cards.push(
      <li key="early" className="reveal panel p-3.5">
        <p className="text-sm text-muted">Early 5★s (before {pool.softPity})</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">
          {earlyCount} <span className="text-base font-normal text-muted">of {exact.length}</span>
        </p>
        <p className="mt-0.5 text-sm text-muted">
          {Math.round(share * 100)}%
          {expectedEarly !== undefined && ` · ~${Math.round(expectedEarly * 100)}% expected`}
        </p>
      </li>,
    );
  }
  if (backToBack.length > 0) {
    const closest = backToBack.reduce((a, b) => (b.pity < a.pity ? b : a));
    cards.push(
      <li key="b2b" className="reveal panel p-3.5">
        <p className="text-sm text-muted">Back-to-back (≤10 pity)</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{backToBack.length}</p>
        <p className="mt-0.5 truncate text-sm text-muted">
          Closest: {closest.name} at pity {closest.pity}
        </p>
      </li>,
    );
  }
  if (nemesis) {
    cards.push(
      <HighlightItem
        key="nemesis"
        label={`${pool.roll} nemesis`}
        pull={nemesis.pull}
        detail={`${nemesis.count} of ${losses.length} ${losses.length === 1 ? "loss" : "losses"}`}
      />,
    );
  }
  if (pool.id === "standard") {
    cards.push(
      <li key="balance" className="reveal panel p-3.5">
        <p className="text-sm text-muted">Standard balance</p>
        <p className="mt-1 text-lg font-semibold tabular-nums">
          {data.sinceCharacter5} <span className="text-sm font-normal text-muted">since 5★ char</span>
        </p>
        <p className="text-lg font-semibold tabular-nums">
          {data.sinceWeapon5} <span className="text-sm font-normal text-muted">since 5★ weapon</span>
        </p>
      </li>,
    );
  }

  if (cards.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">Highlights</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{cards}</ul>
    </section>
  );
}

function HighlightItem({ label, pull, detail }: { label: string; pull: Pull; detail: string }) {
  return (
    <li className="reveal panel flex items-center gap-3 p-3.5">
      <Portrait item={pull.item} name={pull.name} rarity={5} size={46} />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{label}</p>
        <p className="truncate font-semibold">{pull.name}</p>
        <p className="truncate text-sm text-muted tabular-nums">{detail}</p>
      </div>
    </li>
  );
}

const LOG_PAGE = 16;

function FiveStarLog({
  data,
  pool,
  banners,
  tz,
}: {
  data: PoolStats;
  pool: PoolInfo;
  banners: Banner[];
  tz: number;
}) {
  const [limit, setLimit] = useState(LOG_PAGE);
  const newestFirst = data.fives.toReversed();
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">Every 5★</h2>
      {newestFirst.length === 0 ? (
        <p className="text-muted">No 5★ on this banner yet.</p>
      ) : (
        <>
          <ol className="grid gap-3 sm:grid-cols-2">
            {newestFirst.slice(0, limit).map((pull) => (
              <PullCard key={pull.wish.id} pull={pull} pool={pool} version={versionAt(banners, pull.wish, tz)} />
            ))}
          </ol>
          {newestFirst.some((p) => p.atLeast) && (
            <p className="mt-4 text-sm text-muted">
              A + means earlier pulls may be missing from the history. Set your{" "}
              <Link className="underline" href="/settings#starting-point">
                starting point
              </Link>{" "}
              to fix the count.
            </p>
          )}
          {limit < newestFirst.length && (
            <button className="btn mt-4" onClick={() => setLimit(limit + LOG_PAGE)}>
              Show more
            </button>
          )}
        </>
      )}
    </section>
  );
}

function PullCard({ pull, pool, version }: { pull: Pull; pool: PoolInfo; version?: string }) {
  const meta = [version && `v${version}`, !pull.wish.undated && formatDate(pull.wish.time)]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="reveal panel flex items-center gap-3 p-3">
      <Portrait item={pull.item} name={pull.name} rarity={5} size={56} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{pull.name}</p>
        {meta && <p className="text-sm text-muted tabular-nums">{meta}</p>}
        <OutcomeTag outcome={pull.outcome} roll={pool.roll} />
      </div>
      <p className="self-start text-3xl font-semibold">
        <span className="sr-only">Pity </span>
        {pityText(pull)}
      </p>
    </li>
  );
}

function Luck({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const pityShare = useMemo(() => {
    const pities = exactPities(data.fives);
    return pities.length > 0 && pool.expectedPity ? luckierThan(pities, pool.id) : undefined;
  }, [data, pool]);
  const rollShare = useMemo(() => {
    if (!pool.roll || data.won + data.lost < 2) return undefined;
    return rollLuckierThan(data.won, data.lost, pool.id === "weapon" ? 0.75 : 0.5);
  }, [data.won, data.lost, pool.id, pool.roll]);

  if (pityShare === undefined && rollShare === undefined) return null;

  return (
    <section className="reveal space-y-6">
      <h2 className="text-xl font-bold">Your luck</h2>
      {pityShare !== undefined && (
        <LuckBar
          share={pityShare}
          heading="5★ pity"
          note="Estimated from the game's rates, against players with the same number of 5★s on this banner."
        />
      )}
      {rollShare !== undefined && (
        <LuckBar
          share={rollShare}
          heading={`${pool.roll} rolls`}
          note={`Against players who rolled ${data.won + data.lost} ${pool.roll}s.`}
        />
      )}
    </section>
  );
}

function LuckBar({ share, heading, note }: { share: number; heading: string; note: string }) {
  // Nobody is luckier than everyone, so stop short of 0 and 100.
  const percent = Math.min(99, Math.max(1, Math.round(share * 100)));
  return (
    <div>
      <p className="mb-3">
        <span className="text-sm text-muted">{heading} · </span>
        Luckier than <span className="text-2xl font-semibold tabular-nums">{percent}%</span> of players
      </p>
      <div className="relative h-3 rounded-full bg-raised" aria-hidden>
        <span className="absolute inset-y-0 left-1/2 w-px bg-muted" />
        <span
          className="absolute top-1/2 size-5 -translate-1/2 rounded-full border-3 border-surface bg-mark"
          style={{ left: `${percent}%` }}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-sm text-muted" aria-hidden>
        <span>Unlucky</span>
        <span>Average</span>
        <span>Lucky</span>
      </div>
      <p className="mt-2 text-sm text-muted">{note}</p>
    </div>
  );
}

function RollResults({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const count = (outcome: string) => data.fives.filter((f) => f.outcome === outcome).length;
  const parts = [
    { outcome: "won" as const, count: count("won") },
    { outcome: "radiance" as const, count: count("radiance") },
    { outcome: "lost" as const, count: data.lost },
    { outcome: "guaranteed" as const, count: count("guaranteed") },
    { outcome: "unknown" as const, count: count("unknown") },
  ].filter((p) => p.count > 0);
  if (parts.length === 0) return null;

  return (
    <section className="reveal">
      <h2 className="mb-3 text-xl font-bold">{pool.roll} results</h2>
      <div className="mb-4 flex h-5 gap-0.5" aria-hidden>
        {parts.map((p) => (
          <div key={p.outcome} className={`${outcomeFill(p.outcome)} last:rounded-r`} style={{ flexGrow: p.count }} />
        ))}
      </div>
      <ul className="space-y-1.5">
        {parts.map((p) => (
          <li key={p.outcome} className="flex justify-between">
            <OutcomeTag outcome={p.outcome} roll={pool.roll} />
            <span className="font-semibold tabular-nums">{p.count}</span>
          </li>
        ))}
      </ul>
      <p className="mt-5 mb-2 text-sm text-muted">In order, oldest first</p>
      <ol className="flex flex-wrap gap-1.5">
        {data.fives.map((f) => (
          <li key={f.wish.id} title={f.name}>
            <OutcomeIcon outcome={f.outcome} roll={pool.roll} />
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted">
        {data.longestWinStreak > 0 && `Best streak: ${data.longestWinStreak} won in a row. `}
        {data.longestLossStreak > 0 && `Worst: ${data.longestLossStreak} lost in a row. `}
        Guaranteed pulls don&apos;t count towards either.
        {pool.id === "character" &&
          " Since version 5.0, Capturing Radiance tracks a 0–3 counter (starting at 1: +1 on loss, -1 on win, guaranteed featured at 3) for a 55% consolidated win rate."}
        {pool.id === "weapon" &&
          " Featured pool is 75/25 (37.5% per featured weapon). Epitomized Path required 2 Fate Points (2/1) in versions 2.0–4.8 and 1 Fate Point since 5.0, resetting each banner."}
      </p>
    </section>
  );
}

function PitySpread({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const pities = exactPities(data.fives);
  if (pities.length === 0) return null;
  const bins = Array.from({ length: pool.hardPity / 10 }, (_, i) => {
    const from = i * 10 + 1;
    return { from, to: from + 9, count: pities.filter((p) => p >= from && p < from + 10).length };
  });
  const highest = Math.max(...bins.map((b) => b.count));

  return (
    <section className="chart">
      <h2 className="mb-3 text-xl font-bold">When your 5★s arrive</h2>
      <div className="flex h-40 items-end gap-0.5 border-b border-line">
        {bins.map((b) => (
          <div
            key={b.from}
            className="flex h-full flex-1 flex-col items-center justify-end"
            title={`Pulls ${b.from} to ${b.to}: ${b.count}`}
          >
            {b.count > 0 && <span className="text-sm tabular-nums">{b.count}</span>}
            <div
              className="grow-bar w-full max-w-6 rounded-t bg-mark"
              style={{ height: `${(b.count / highest) * 82}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5 text-center text-xs text-muted tabular-nums">
        {bins.map((b) => (
          <span key={b.from} className="flex-1">
            {b.to}
          </span>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted">Number of 5★s by pity, in steps of 10 pulls.</p>
    </section>
  );
}

function ElementSpread({ data }: { data: PoolStats }) {
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const pull of data.fives) {
      const element = pull.item?.element;
      if (element) map.set(element, (map.get(element) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.fives]);

  const total = counts.reduce((sum, [, n]) => sum + n, 0);
  if (total < 2) return null;

  return (
    <section className="reveal">
      <h2 className="mb-3 text-xl font-bold">5★ characters by element</h2>
      <div className="mb-3 flex h-4 gap-0.5 overflow-hidden rounded-sm" aria-hidden>
        {counts.map(([element, count]) => (
          <div
            key={element}
            style={{ flexGrow: count, background: elementColor(element) }}
            title={`${element}: ${count}`}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        {counts.map(([element, count]) => (
          <li key={element} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: elementColor(element) }} aria-hidden />
            <span>{element}</span>
            <span className="font-semibold tabular-nums">{count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SpendOverTime({
  data,
  wishes,
  banners,
  pool,
  tz,
}: {
  data: PoolStats;
  wishes: Wish[];
  banners: Banner[];
  pool: PoolInfo;
  tz: number;
}) {
  const byVersion = pool.id === "character" || pool.id === "weapon" || pool.id === "chronicled";
  const bars = useMemo(() => {
    const implied = new Map([...data.fives, ...data.fours].map((p) => [p.wish.id, p.implied]));
    const poolWishes = wishes.filter((w) => poolOf(w.type) === pool.id);
    const totals = new Map<string, { label: string; order: number; pulls: number }>();
    if (byVersion) {
      const poolBanners = banners.filter((b) => poolOf(b.type) === pool.id);
      for (const wish of poolWishes) {
        const match = bannersAt(poolBanners, wallToMs(wish.time, tz), tz).find((b) => b.type === wish.type);
        if (!match) continue;
        const entry = totals.get(match.version);
        const count = (wish.untracked ?? 1) + (implied.get(wish.id) ?? 0);
        if (entry) entry.pulls += count;
        else totals.set(match.version, { label: match.version, order: wallToMs(wish.time, tz), pulls: count });
      }
    } else {
      for (const wish of poolWishes) {
        if (wish.undated) continue;
        const month = wish.time.slice(0, 7);
        const entry = totals.get(month);
        const count = (wish.untracked ?? 1) + (implied.get(wish.id) ?? 0);
        if (entry) entry.pulls += count;
        else
          totals.set(month, {
            label: formatDate(`${month}-01`).replace(/^\d+ /, ""),
            order: wallToMs(`${month}-01 00:00:00`, tz),
            pulls: count,
          });
      }
    }
    return [...totals.values()].sort((a, b) => a.order - b.order).slice(-10);
  }, [data.fives, data.fours, wishes, banners, pool.id, tz, byVersion]);

  if (bars.length < 2) return null;
  const highest = Math.max(...bars.map((b) => b.pulls));
  const peak = bars.reduce((a, b) => (b.pulls > a.pulls ? b : a));

  return (
    <section className="chart">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">{byVersion ? "Pulls by version" : "Pulls by month"}</h2>
        <p className="text-sm text-muted">
          Most active: <span className="font-semibold text-fg">{peak.label}</span> ({peak.pulls.toLocaleString("en")})
        </p>
      </div>
      <div className="flex h-36 items-end gap-1.5 border-b border-line">
        {bars.map((b) => (
          <div
            key={b.label}
            className="flex h-full flex-1 flex-col items-center justify-end"
            title={`${b.label}: ${b.pulls} pulls (${(b.pulls * PRIMOGEMS_PER_WISH).toLocaleString("en")} primogems)`}
          >
            <span className="text-xs tabular-nums">{b.pulls}</span>
            <div
              className="grow-bar w-full max-w-8 rounded-t bg-mark"
              style={{ height: `${(b.pulls / highest) * 80}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-center text-xs text-muted tabular-nums">
        {bars.map((b) => (
          <span key={b.label} className="flex-1 truncate">
            {b.label}
          </span>
        ))}
      </div>
    </section>
  );
}

/** Quiet, collapsed-by-default account-wide primogem tally. */
function AllBannersSpend({ stats }: { stats: AccountStats }) {
  const active = POOLS.filter((p) => stats[p.id].total > 0);
  const totalPulls = active.reduce((sum, p) => sum + stats[p.id].total, 0);
  const totalFives = active.reduce((sum, p) => sum + stats[p.id].fives.length, 0);
  if (totalPulls === 0) return null;

  return (
    <details className="border-t border-line pt-4 text-sm text-muted">
      <summary className="w-fit list-none underline decoration-dotted underline-offset-4 hover:text-fg">
        Total primogems spent across all banners
      </summary>
      <div className="mt-3 space-y-2">
        <p>
          <span className="font-semibold text-fg tabular-nums">
            {(totalPulls * PRIMOGEMS_PER_WISH).toLocaleString("en")}
          </span>{" "}
          primogems across{" "}
          <span className="font-semibold text-fg tabular-nums">{totalPulls.toLocaleString("en")}</span>{" "}
          {totalPulls === 1 ? "wish" : "wishes"} ({totalFives} 5★)
        </p>
        {active.length > 1 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {active.map((p) => (
              <li key={p.id}>
                {p.name}:{" "}
                <span className="tabular-nums">{(stats[p.id].total * PRIMOGEMS_PER_WISH).toLocaleString("en")}</span>{" "}
                ({stats[p.id].total.toLocaleString("en")})
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
