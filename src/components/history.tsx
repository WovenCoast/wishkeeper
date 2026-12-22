"use client";

import { useMemo, useState } from "react";
import { findItem } from "@/lib/catalog";
import { db } from "@/lib/db";
import { BANNER_NAMES, getPool, POOLS, poolOf } from "@/lib/pools";
import type { Pull } from "@/lib/stats";
import type { Pool, Wish } from "@/lib/types";
import { useTracker } from "./tracker";
import { OutcomeTag, PageTitle, pityText, Portrait } from "./ui";

const PAGE = 100;

/** Joins typed-in 3★s that follow each other, so a run reads as one line however it was typed in. */
function joinRuns(wishes: Wish[]): Wish[][] {
  const rows: Wish[][] = [];
  for (const wish of wishes) {
    const last = rows.at(-1);
    if (wish.untracked && last?.[0].untracked && poolOf(last[0].type) === poolOf(wish.type)) last.push(wish);
    else rows.push([wish]);
  }
  return rows;
}

export function History() {
  const { wishes, stats, index } = useTracker();
  const [pool, setPool] = useState<Pool | "all">("all");
  const [rarity, setRarity] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const pulls = useMemo(() => {
    const byId = new Map<string, Pull>();
    for (const s of Object.values(stats)) for (const p of [...s.fives, ...s.fours]) byId.set(p.wish.id, p);
    return byId;
  }, [stats]);

  const query = search.trim().toLowerCase();
  const matches = joinRuns(
    wishes
      .filter(
        (w) =>
          (pool === "all" || poolOf(w.type) === pool) &&
          (rarity === "all" || (!w.untracked && w.rarity >= Number(rarity))) &&
          (!query || w.name.toLowerCase().includes(query)),
      )
      .reverse(),
  );

  return (
    <>
      <PageTitle>History</PageTitle>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
        <select
          id="history-pool"
          aria-label="Banner type"
          className="field"
          value={pool}
          onChange={(e) => setPool(e.target.value as Pool | "all")}
        >
          <option value="all">All banners</option>
          {POOLS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          id="history-rarity"
          aria-label="Rarity"
          className="field"
          value={rarity}
          onChange={(e) => setRarity(e.target.value)}
        >
          <option value="all">Any rarity</option>
          <option value="4">4★ and 5★</option>
          <option value="5">5★ only</option>
        </select>
        <input
          id="history-search"
          type="search"
          aria-label="Search by name"
          placeholder="Search by name"
          className="field"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <p className="mb-3 text-sm text-muted" role="status">
        {matches.length.toLocaleString("en")} {matches.length === 1 ? "entry" : "entries"}
      </p>
      {matches.length > 0 && (
        <div className="panel relative overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="th">Item</th>
                <th className="th text-right!">Pity</th>
                <th className="th">Result</th>
                <th className="th">Banner</th>
                <th className="th">Server time</th>
                <th className="th">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {matches.slice(0, limit).map((row) => {
                const [w] = row;
                return w.untracked ? (
                  <RunRow key={w.id} run={row} />
                ) : (
                  <Row key={w.id} wish={w} pull={pulls.get(w.id)} item={findItem(index, w.itemId, w.name)} />
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {limit < matches.length && (
        <button className="btn mt-4" onClick={() => setLimit(limit + PAGE)}>
          Show {Math.min(PAGE, matches.length - limit)} more
        </button>
      )}
    </>
  );
}

/** A run of typed-in 3★s. Only how many there were is known, so there's no date or name to show. */
function RunRow({ run }: { run: Wish[] }) {
  const count = run.reduce((sum, w) => sum + (w.untracked ?? 0), 0);
  return (
    <tr>
      <td className="td" colSpan={5}>
        <span className="flex items-center gap-3 text-sm">
          <span className="w-8 text-right tabular-nums">{count}</span>
          <span className="whitespace-nowrap">× 3★</span>
          <span className="h-1 flex-1 rounded-full bg-pip-three" aria-hidden />
        </span>
      </td>
      <td className="td text-right">
        <button
          className="text-sm text-danger underline"
          aria-label={`Delete ${count} 3★ pulls`}
          onClick={() => void db.wishes.bulkDelete(run.map((w) => [w.uid, w.id]))}
        >
          Delete
        </button>
      </td>
    </tr>
  );
}

function Row({ wish, pull, item }: { wish: Wish; pull?: Pull; item: Pull["item"] }) {
  return (
    <tr>
      <td className="td">
        <span className="flex items-center gap-3">
          <Portrait item={item} name={wish.name} rarity={wish.rarity} size={32} />
          <span className={wish.rarity === 3 ? "text-muted" : "font-semibold"}>{wish.name}</span>
        </span>
      </td>
      <td className="td text-right tabular-nums">{pull && pityText(pull)}</td>
      <td className="td">{pull && <OutcomeTag outcome={pull.outcome} roll={getPool(poolOf(wish.type)).roll} />}</td>
      <td className="td whitespace-nowrap">{BANNER_NAMES[wish.type]}</td>
      <td className="td whitespace-nowrap text-muted tabular-nums">{wish.time.slice(0, 16)}</td>
      <td className="td text-right">
        {wish.source === "manual" && (
          <button
            className="text-sm text-danger underline"
            aria-label={`Delete ${wish.name}`}
            onClick={() => void db.wishes.delete([wish.uid, wish.id])}
          >
            Delete
          </button>
        )}
      </td>
    </tr>
  );
}
