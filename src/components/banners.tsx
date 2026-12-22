"use client";

import { useMemo, useState } from "react";
import { bannerKey, bannersAt } from "@/lib/catalog";
import type { AccountStats } from "@/lib/stats";
import { momentToMs, wallToMs } from "@/lib/time";
import type { Banner, Wish } from "@/lib/types";
import { groupByVersion } from "@/lib/versions";
import { CurrentPhase } from "./current-phase";
import { useNow, useTracker } from "./tracker";
import { PageTitle } from "./ui";
import { VersionBlock, type Spend } from "./version-block";

const PAGE = 4;

/** Totals your pulls on each banner in one pass over the history. */
function spendByBanner(banners: Banner[], wishes: Wish[], stats: AccountStats, tz: number): Map<string, Spend> {
  const fives = new Map(Object.values(stats).flatMap((pool) => pool.fives.map((f) => [f.wish.id, f])));
  const windows = banners.map((b) => ({
    type: b.type,
    start: momentToMs(b.start, tz),
    end: momentToMs(b.end, tz),
    spend: { pulls: 0, fives: [] } as Spend,
    key: bannerKey(b),
  }));
  for (const wish of wishes) {
    const ms = wallToMs(wish.time, tz);
    const match = windows.find((w) => w.type === wish.type && w.start <= ms && ms <= w.end);
    if (!match) continue;
    match.spend.pulls += wish.untracked ?? 1;
    const five = fives.get(wish.id);
    if (five) match.spend.fives.push(five);
  }
  return new Map(windows.map((w) => [w.key, w.spend]));
}

export function Banners() {
  const { index, wishes, stats, tz } = useTracker();
  const now = useNow();
  const [limit, setLimit] = useState(PAGE);
  const [mineOnly, setMineOnly] = useState(false);

  const { banners } = index.catalog;
  const spend = useMemo(() => spendByBanner(banners, wishes, stats, tz), [banners, wishes, stats, tz]);
  const current = bannersAt(banners, now, tz);
  const versions = useMemo(() => groupByVersion(banners, tz), [banners, tz]).filter((v) => {
    const all = v.phases.flatMap((p) => p.banners);
    return (
      all.some((b) => momentToMs(b.end, tz) < now) && (!mineOnly || all.some((b) => spend.get(bannerKey(b))!.pulls > 0))
    );
  });

  return (
    <>
      <PageTitle>Banners</PageTitle>
      <section className="mb-12">
        <h2 className="mb-4 text-xl font-bold">Running now</h2>
        {current.length === 0 ? (
          <p className="text-muted">No event banners are running on your server right now.</p>
        ) : (
          <div className="space-y-4">
            {groupByVersion(current, tz).flatMap((v) =>
              v.phases.map((phase) => (
                <CurrentPhase key={v.version + phase.number} version={v.version} phase={phase} spend={spend} now={now} />
              )),
            )}
          </div>
        )}
      </section>
      <section>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Past banners</h2>
          <label className="flex items-center gap-2">
            <input
              id="mine-only"
              type="checkbox"
              className="size-4 accent-(--accent)"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
            />
            Only ones I pulled on
          </label>
        </div>
        {versions.length === 0 && <p className="text-muted">You haven&apos;t pulled on any past banner yet.</p>}
        <div className="space-y-14">
          {versions.slice(0, limit).map((v) => (
            <VersionBlock key={v.version} version={v} spend={spend} mineOnly={mineOnly} now={now} />
          ))}
        </div>
        {limit < versions.length && (
          <button className="btn mt-10" onClick={() => setLimit(limit + PAGE)}>
            Show older versions
          </button>
        )}
      </section>
    </>
  );
}
