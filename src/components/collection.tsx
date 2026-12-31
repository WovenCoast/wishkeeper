"use client";

import { useMemo, useState } from "react";
import { versionAt } from "@/lib/catalog";
import { getPool, poolOf } from "@/lib/pools";
import { summariseItems, type ItemSummary } from "@/lib/stats";
import { formatDate } from "@/lib/time";
import type { Banner, ItemKind } from "@/lib/types";
import { useTracker } from "./tracker";
import { OutcomeTag, PageTitle, pityText, Portrait, Tabs } from "./ui";

type Sort = "copies" | "luckiest" | "unluckiest" | "recent" | "name";

const lastTime = (s: ItemSummary) => s.pulls[s.pulls.length - 1].wish.time;
const bestPity = (s: ItemSummary) =>
  Math.min(...s.pulls.map((p) => (!p.atLeast && p.pity !== undefined ? p.pity : Infinity)));
const worstPity = (s: ItemSummary) =>
  Math.max(...s.pulls.map((p) => (!p.atLeast && p.pity !== undefined ? p.pity : -1)));
const copyLabel = (kind: ItemKind, index: number) => `${kind === "character" ? "C" : "R"}${index}`;

const SORTS: Record<Sort, { name: (kind: ItemKind) => string; compare: (a: ItemSummary, b: ItemSummary) => number }> = {
  recent: {
    name: () => "Most recent",
    compare: (a, b) => (lastTime(a) < lastTime(b) ? 1 : lastTime(a) > lastTime(b) ? -1 : 0),
  },
  copies: {
    name: (kind) => (kind === "character" ? "Highest constellation" : "Highest refinement"),
    compare: (a, b) => b.pulls.length - a.pulls.length,
  },
  luckiest: { name: () => "Lowest pity", compare: (a, b) => bestPity(a) - bestPity(b) },
  unluckiest: { name: () => "Highest pity", compare: (a, b) => worstPity(b) - worstPity(a) },
  name: { name: () => "Name", compare: (a, b) => a.name.localeCompare(b.name) },
};

export function Collection() {
  const { stats, index, tz } = useTracker();
  const [kind, setKind] = useState<ItemKind>("character");
  const [rarity, setRarity] = useState<"5" | "4">("5");
  const [sort, setSort] = useState<Sort>("recent");

  const all = useMemo(() => summariseItems(stats), [stats]);
  const items = all
    .filter((s) => s.rarity === Number(rarity) && s.pulls[0].wish.kind === kind)
    .sort(SORTS[sort].compare);
  const banners = index.catalog.banners;

  return (
    <>
      <PageTitle>Collection</PageTitle>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Tabs
          label="Item type"
          options={[
            { id: "character", name: "Characters" },
            { id: "weapon", name: "Weapons" },
          ]}
          value={kind}
          onChange={setKind}
        />
        <Tabs
          label="Rarity"
          options={[
            { id: "5", name: "5★" },
            { id: "4", name: "4★" },
          ]}
          value={rarity}
          onChange={setRarity}
        />
        <select
          id="sort"
          aria-label="Sort by"
          className="field ml-auto w-auto"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
        >
          {Object.entries(SORTS).map(([id, s]) => (
            <option key={id} value={id}>
              {s.name(kind)}
            </option>
          ))}
        </select>
      </div>
      {items.length === 0 ? (
        <p className="py-10 text-muted">
          No {rarity}★ {kind}s in your history yet.
        </p>
      ) : rarity === "5" ? (
        <ul key={kind} className="enter divide-y divide-line border-y border-line">
          {items.map((s) => (
            <FiveStarItem key={s.name} summary={s} kind={kind} banners={banners} tz={tz} />
          ))}
        </ul>
      ) : (
        <ul key={kind} className="enter grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((s) => (
            <li key={s.name} className="reveal flex items-start gap-3 border-b border-line py-3">
              <Portrait item={s.item} name={s.name} rarity={4} size={44} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2">
                  <span className="truncate font-semibold">{s.name}</span>
                  <span className="shrink-0 text-sm text-muted tabular-nums">
                    {copyLabel(kind, s.pulls.length - 1)}
                  </span>
                </p>
                <ol className="mt-1.5 flex flex-wrap gap-1.5 text-xs tabular-nums">
                  {s.pulls.map((pull, i) => {
                    const version = versionAt(banners, pull.wish, tz);
                    const detail = [
                      copyLabel(kind, i),
                      `pity ${pityText(pull)}`,
                      version && `v${version}`,
                      !pull.wish.undated && formatDate(pull.wish.time),
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <li key={pull.wish.id} className="rounded-sm bg-raised px-1.5 py-0.5" title={detail}>
                        <span className="text-muted">{copyLabel(kind, i)}</span>{" "}
                        <span className="font-semibold">{pityText(pull)}</span>
                        {version && <span className="text-muted"> · v{version}</span>}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FiveStarItem({
  summary,
  kind,
  banners,
  tz,
}: {
  summary: ItemSummary;
  kind: ItemKind;
  banners: Banner[];
  tz: number;
}) {
  return (
    <li className="reveal grid gap-x-8 gap-y-3 py-4 md:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="flex items-center gap-3 self-start">
        <Portrait item={summary.item} name={summary.name} rarity={5} size={56} />
        <div>
          <p className="font-semibold">{summary.name}</p>
          <p className="text-sm text-muted tabular-nums">{copyLabel(kind, summary.pulls.length - 1)}</p>
        </div>
      </div>
      <ol className="space-y-1 self-center">
        {summary.pulls.map((pull, i) => {
          const version = versionAt(banners, pull.wish, tz);
          const meta = [version && `v${version}`, !pull.wish.undated && formatDate(pull.wish.time)]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={pull.wish.id} className="grid grid-cols-[2.5rem_3rem_minmax(0,1fr)_auto] items-baseline gap-3">
              <span className="text-sm font-medium text-muted tabular-nums">{copyLabel(kind, i)}</span>
              <span className="text-lg font-semibold tabular-nums">{pityText(pull)}</span>
              <span>
                {pull.outcome === "none" ? (
                  <span className="text-sm">{getPool(poolOf(pull.wish.type)).name} banner</span>
                ) : (
                  <OutcomeTag outcome={pull.outcome} roll={getPool(poolOf(pull.wish.type)).roll} />
                )}
              </span>
              <span className="text-sm text-muted tabular-nums">{meta || "–"}</span>
            </li>
          );
        })}
      </ol>
    </li>
  );
}
