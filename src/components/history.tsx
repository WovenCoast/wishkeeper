"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { findItem, versionAt, type CatalogIndex } from "@/lib/catalog";
import { db } from "@/lib/db";
import { BANNER_NAMES, getPool, POOLS, poolOf } from "@/lib/pools";
import type { Pull } from "@/lib/stats";
import { formatDate } from "@/lib/time";
import type { Pool, Wish } from "@/lib/types";
import { useTracker } from "./tracker";
import { OutcomeTag, PageTitle, pityText, Portrait } from "./ui";

const PAGE = 100;

const WIDE = "(min-width: 48rem)";

/** Whether there's room for the table. Matches where the bottom bar gives way to the top menu. */
function useWide(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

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
  const { wishes, stats, index, tz } = useTracker();
  const [pool, setPool] = useState<Pool | "all">("all");
  const [rarity, setRarity] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const wide = useWide();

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
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_2fr]">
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
          className="field max-sm:col-span-2"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <p className="mb-3 text-sm text-muted" role="status">
        {matches.length.toLocaleString("en")} {matches.length === 1 ? "entry" : "entries"}
      </p>
      {matches.length > 0 &&
        (wide ? (
          <Table rows={matches.slice(0, limit)} pulls={pulls} index={index} tz={tz} />
        ) : (
          <Cards rows={matches.slice(0, limit)} pulls={pulls} index={index} tz={tz} />
        ))}
      {limit < matches.length && (
        <button className="btn mt-4" onClick={() => setLimit(limit + PAGE)}>
          Show {Math.min(PAGE, matches.length - limit)} more
        </button>
      )}
    </>
  );
}

interface RowsProps {
  rows: Wish[][];
  pulls: Map<string, Pull>;
  index: CatalogIndex;
  tz: number;
}

function Table({ rows, pulls, index, tz }: RowsProps) {
  return (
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
          {rows.map((row) => {
            const [w] = row;
            return w.untracked ? (
              <RunRow key={w.id} run={row} />
            ) : (
              <Row
                key={w.id}
                wish={w}
                pull={pulls.get(w.id)}
                item={findItem(index, w.itemId, w.name)}
                version={versionAt(index.catalog.banners, w, tz)}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The same history for phones: full cards for 4★s and 5★s, and slim lines for the 3★s between them. */
function Cards({ rows, pulls, index, tz }: RowsProps) {
  return (
    <ul className="space-y-2">
      {rows.map((row) => {
        const [w] = row;
        if (w.untracked) {
          return (
            <li key={w.id} className="flex items-center gap-3 px-3 py-1 text-sm">
              <RunLine run={row} />
              <DeleteButton wishes={row} label={`${countRun(row)} 3★ pulls`} />
            </li>
          );
        }
        const item = findItem(index, w.itemId, w.name);
        const pull = pulls.get(w.id);
        const version = versionAt(index.catalog.banners, w, tz);
        return pull ? (
          <PullCard key={w.id} pull={pull} item={item} version={version} />
        ) : (
          <li key={w.id} className="flex items-center gap-3 px-3 py-1 text-sm text-muted">
            <Portrait item={item} name={w.name} rarity={w.rarity} size={28} />
            <span className="min-w-0 flex-1 truncate">{w.name}</span>
            {!w.undated && <span className="whitespace-nowrap">{formatDate(w.time)}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function PullCard({ pull, item, version }: { pull: Pull; item: Pull["item"]; version?: string }) {
  const { wish } = pull;
  return (
    <li className={`reveal panel flex gap-3 p-3 ${wish.rarity === 5 ? "border-mark!" : ""}`}>
      <Portrait item={item} name={wish.name} rarity={wish.rarity} size={52} />
      <div className="min-w-0 flex-1">
        <p className="leading-snug font-semibold">{wish.name}</p>
        <p className="text-sm text-muted">
          {BANNER_NAMES[wish.type]}
          {version && ` · v${version}`}
        </p>
        {!wish.undated && (
          <p className="text-sm text-muted">
            {formatDate(wish.time)}, <span className="tabular-nums">{wish.time.slice(11, 16)}</span>
          </p>
        )}
        <OutcomeTag outcome={pull.outcome} roll={getPool(poolOf(wish.type)).roll} />
      </div>
      <div className="flex flex-col items-end justify-between">
        <p className="text-right leading-none">
          <span className="block text-2xl font-semibold">{pityText(pull)}</span>
          <span className="text-xs text-muted">pity</span>
        </p>
        {wish.source === "manual" && <DeleteButton wishes={[wish]} label={wish.name} />}
      </div>
    </li>
  );
}

const countRun = (run: Wish[]) => run.reduce((sum, w) => sum + (w.untracked ?? 0), 0);

function RunLine({ run }: { run: Wish[] }) {
  return (
    <span className="flex flex-1 items-center gap-3 text-sm">
      <span className="w-8 text-right tabular-nums">{countRun(run)}</span>
      <span className="whitespace-nowrap">× 3★</span>
      <span className="h-1 flex-1 rounded-full bg-pip-three" aria-hidden />
    </span>
  );
}

function DeleteButton({ wishes, label }: { wishes: Wish[]; label: string }) {
  return (
    <button
      className="text-sm text-danger underline"
      aria-label={`Delete ${label}`}
      onClick={() => void db.wishes.bulkDelete(wishes.map((w) => [w.uid, w.id]))}
    >
      Delete
    </button>
  );
}

/** A run of typed-in 3★s. Only how many there were is known, so there's no date or name to show. */
function RunRow({ run }: { run: Wish[] }) {
  return (
    <tr>
      <td className="td" colSpan={5}>
        <RunLine run={run} />
      </td>
      <td className="td text-right">
        <DeleteButton wishes={run} label={`${countRun(run)} 3★ pulls`} />
      </td>
    </tr>
  );
}

function Row({ wish, pull, item, version }: { wish: Wish; pull?: Pull; item: Pull["item"]; version?: string }) {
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
      <td className="td whitespace-nowrap">
        {BANNER_NAMES[wish.type]}
        {version && <span className="text-muted tabular-nums"> · v{version}</span>}
      </td>
      <td className="td whitespace-nowrap text-muted tabular-nums">{wish.undated ? "–" : wish.time.slice(0, 16)}</td>
      <td className="td text-right">
        {wish.source === "manual" && <DeleteButton wishes={[wish]} label={wish.name} />}
      </td>
    </tr>
  );
}
