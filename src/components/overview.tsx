"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { chanceWithin, luckierThan } from "@/lib/odds";
import { getPool, POOLS, type PoolInfo } from "@/lib/pools";
import { exactPities, type PoolStats, type Pull } from "@/lib/stats";
import { formatDate } from "@/lib/time";
import type { Pool } from "@/lib/types";
import { PityTimeline } from "./pity-timeline";
import { RunGrid } from "./run-grid";
import { SplashArt } from "./splash-art";
import { useTracker } from "./tracker";
import { OutcomeIcon, OutcomeTag, outcomeFill, PageTitle, pityText, Portrait, Stat, Tabs } from "./ui";

export function Overview() {
  const { stats, wishes, account } = useTracker();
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
        <div className="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <FiveStarLog data={data} pool={pool} />
          <aside className="space-y-10">
            <Luck data={data} pool={pool} />
            {pool.roll && <RollResults data={data} pool={pool} />}
            <PitySpread data={data} pool={pool} />
          </aside>
        </div>
      </div>
    </>
  );
}

function chance(value: number): string {
  // Rounding up to 100% would promise a 5★ that isn't certain.
  if (value < 1 && value > 0.99) return ">99%";
  return `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;
}

function CurrentRun({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const left = Math.max(1, pool.hardPity - data.pity);
  const latest = data.fives.at(-1);
  const next =
    pool.roll === undefined
      ? undefined
      : data.guaranteed === undefined
        ? "Not known yet if it's guaranteed"
        : data.guaranteed
          ? "Guaranteed to be featured"
          : `Decided by a ${pool.roll}`;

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
            <Stat label="5★ on the next pull" value={chance(chanceWithin(1, data.pity, pool.id))} />
            <Stat label="5★ within 10 pulls" value={chance(chanceWithin(10, data.pity, pool.id))} />
            <Stat label="5★ certain within" value={`${left} ${left === 1 ? "pull" : "pulls"}`} note={next} />
          </dl>
        </div>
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
    <dl className="reveal grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
      <Stat
        label="Total pulls"
        value={data.total.toLocaleString("en")}
        note={`${(data.total * 160).toLocaleString("en")} primogems`}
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
          label={`${pool.roll}s won`}
          value={data.winRate === undefined ? "–" : `${Math.round(data.winRate * 100)}%`}
          note={`${data.won} won, ${data.lost} lost`}
        />
      )}
      <Stat
        label="4★ pulled"
        value={data.fours.length}
        note={data.averagePity4 !== undefined && `Average pity ${data.averagePity4.toFixed(1)}`}
      />
    </dl>
  );
}

const LOG_PAGE = 16;

function FiveStarLog({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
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
              <PullCard key={pull.wish.id} pull={pull} pool={pool} />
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

function PullCard({ pull, pool }: { pull: Pull; pool: PoolInfo }) {
  return (
    <li className="reveal panel flex items-center gap-3 p-3">
      <Portrait item={pull.item} name={pull.name} rarity={5} size={56} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{pull.name}</p>
        <p className="text-sm text-muted">{formatDate(pull.wish.time)}</p>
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
  const share = useMemo(() => {
    const pities = exactPities(data.fives);
    return pities.length > 0 && pool.expectedPity ? luckierThan(pities, pool.id) : undefined;
  }, [data, pool]);
  if (share === undefined) return null;

  // Nobody is luckier than everyone, so stop short of 0 and 100.
  const percent = Math.min(99, Math.max(1, Math.round(share * 100)));
  return (
    <section className="reveal">
      <h2 className="mb-2 text-xl font-bold">Your luck</h2>
      <p className="mb-4">
        Luckier than <span className="text-3xl font-semibold">{percent}%</span> of players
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
      <p className="mt-3 text-sm text-muted">
        Estimated from the game&apos;s rates, against players with the same number of 5★s on this banner. Only pity
        counts here, not {pool.roll ? `${pool.roll}s` : "which 5★ you got"}.
      </p>
    </section>
  );
}

function RollResults({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const count = (outcome: string) => data.fives.filter((f) => f.outcome === outcome).length;
  const parts = [
    { outcome: "won" as const, count: data.won },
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
        {pool.id === "character" && " HoYoverse puts the win rate at 55% since version 5.0."}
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
