"use client";

import { useMemo, useState } from "react";
import { getPool, poolOf } from "@/lib/pools";
import { summariseItems, type ItemSummary } from "@/lib/stats";
import { formatDate } from "@/lib/time";
import type { ItemKind } from "@/lib/types";
import { useTracker } from "./tracker";
import { OutcomeTag, PageTitle, pityText, Portrait, Tabs } from "./ui";

type Sort = "copies" | "luckiest" | "unluckiest" | "recent" | "name";

const lastTime = (s: ItemSummary) => s.pulls[s.pulls.length - 1].wish.time;

const SORTS: Record<Sort, { name: string; compare: (a: ItemSummary, b: ItemSummary) => number }> = {
  copies: { name: "Most copies", compare: (a, b) => b.pulls.length - a.pulls.length },
  luckiest: { name: "Lowest average pity", compare: (a, b) => (a.averagePity ?? 999) - (b.averagePity ?? 999) },
  unluckiest: { name: "Highest average pity", compare: (a, b) => (b.averagePity ?? -1) - (a.averagePity ?? -1) },
  recent: { name: "Most recent", compare: (a, b) => (lastTime(a) < lastTime(b) ? 1 : -1) },
  name: { name: "Name", compare: (a, b) => a.name.localeCompare(b.name) },
};

export function Collection() {
  const { stats } = useTracker();
  const [kind, setKind] = useState<ItemKind>("character");
  const [rarity, setRarity] = useState<"5" | "4">("5");
  const [sort, setSort] = useState<Sort>("copies");

  const all = useMemo(() => summariseItems(stats), [stats]);
  const items = all
    .filter((s) => s.rarity === Number(rarity) && s.pulls[0].wish.kind === kind)
    .sort(SORTS[sort].compare);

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
              {s.name}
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
            <FiveStarItem key={s.name} summary={s} />
          ))}
        </ul>
      ) : (
        <ul key={kind} className="enter grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((s) => (
            <li key={s.name} className="reveal flex items-center gap-3 border-b border-line py-3">
              <Portrait item={s.item} name={s.name} rarity={4} size={44} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{s.name}</p>
                <p className="text-sm text-muted">
                  {s.pulls.length} {s.pulls.length === 1 ? "copy" : "copies"}
                  {s.averagePity !== undefined && `, average pity ${s.averagePity.toFixed(1)}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FiveStarItem({ summary }: { summary: ItemSummary }) {
  return (
    <li className="reveal grid gap-x-8 gap-y-3 py-4 md:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="flex items-center gap-3 self-start">
        <Portrait item={summary.item} name={summary.name} rarity={5} size={56} />
        <div>
          <p className="font-semibold">{summary.name}</p>
          <p className="text-sm text-muted">
            {summary.pulls.length} {summary.pulls.length === 1 ? "copy" : "copies"}
            {summary.averagePity !== undefined && `, average pity ${summary.averagePity.toFixed(1)}`}
          </p>
        </div>
      </div>
      <ol className="space-y-1 self-center">
        {summary.pulls.map((pull) => (
          <li key={pull.wish.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-baseline gap-3">
            <span className="text-lg font-semibold tabular-nums">{pityText(pull)}</span>
            <span>
              {pull.outcome === "none" ? (
                <span className="text-sm">{getPool(poolOf(pull.wish.type)).name} banner</span>
              ) : (
                <OutcomeTag outcome={pull.outcome} roll={getPool(poolOf(pull.wish.type)).roll} />
              )}
            </span>
            <span className="text-sm text-muted">{formatDate(pull.wish.time)}</span>
          </li>
        ))}
      </ol>
    </li>
  );
}
