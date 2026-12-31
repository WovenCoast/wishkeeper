"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { PoolInfo } from "@/lib/pools";
import type { PoolStats, Pull } from "@/lib/stats";
import { formatDate } from "@/lib/time";
import { OutcomeTag, outcomeFill, pityText, Portrait } from "./ui";

/** Columns spread out to fill the chart, and scroll once they reach their narrowest. */
const COLUMN = "min-w-15 max-w-24 flex-1";

/** Each 5★ as a column as tall as its pity, topped with its portrait. Oldest on the left. */
export function PityTimeline({ data, pool }: { data: PoolStats; pool: PoolInfo }) {
  const [picked, setPicked] = useState<string>();
  const scroller = useRef<HTMLDivElement>(null);
  const selected = data.fives.find((f) => f.wish.id === picked) ?? data.fives.at(-1)!;
  const at = (pity: number) => `${(Math.min(pity, pool.hardPity) / pool.hardPity) * 100}%`;

  // Highest first, so its label goes above its line and the other's goes below.
  const levels = [
    ...(pool.softPity ? [{ pity: pool.softPity, label: `Soft pity ${pool.softPity}`, line: "bg-line" }] : []),
    ...(data.averagePity !== undefined
      ? [{ pity: data.averagePity, label: `Your average ${data.averagePity.toFixed(0)}`, line: "bg-mark" }]
      : []),
  ].sort((a, b) => b.pity - a.pity);

  // A long history opens on the newest pulls.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  return (
    <section className="chart">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-xl font-bold">Pity timeline</h2>
        <p className="flex flex-wrap items-center gap-x-3" aria-live="polite">
          <span className="font-semibold">{selected.name}</span>
          <span className="text-muted">
            {pityText(selected)} pulls{!selected.wish.undated && `, ${formatDate(selected.wish.time)}`}
          </span>
          <OutcomeTag outcome={selected.outcome} roll={pool.roll} />
        </p>
      </div>
      <div className="panel">
        <div ref={scroller} className="relative overflow-x-auto px-4 pt-20 pb-3">
          <div className="relative w-max min-w-full">
            <div className="relative h-52 border-b border-line">
              {levels.map((level, i) => (
                <Level key={level.label} {...level} bottom={at(level.pity)} above={i === 0} />
              ))}
              <ol className="relative mr-32 flex h-full items-end">
                {data.fives.map((pull) => (
                  <Column
                    key={pull.wish.id}
                    pull={pull}
                    height={at(pull.pity ?? 0)}
                    active={pull === selected}
                    onPick={() => setPicked(pull.wish.id)}
                  />
                ))}
              </ol>
            </div>
            <ol className="mt-1.5 mr-32 flex text-center text-xs text-muted" aria-hidden>
              {data.fives.map((pull) => (
                <li key={pull.wish.id} className={COLUMN}>
                  {pull.wish.undated ? "–" : formatDate(pull.wish.time).replace(/ \d+$/, "")}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/** A line across the chart, labelled in the empty margin to the right of the columns. */
function Level({ bottom, label, line, above }: { bottom: string; label: string; line: string; above: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-x-0 h-px ${line}`} style={{ bottom }}>
      <span className={`absolute right-0 text-xs whitespace-nowrap text-muted ${above ? "bottom-1" : "top-1"}`}>
        {label}
      </span>
    </div>
  );
}

function Column({
  pull,
  height,
  active,
  onPick,
}: {
  pull: Pull;
  height: string;
  active: boolean;
  onPick: () => void;
}) {
  return (
    <li className={`h-full ${COLUMN}`}>
      <button
        type="button"
        aria-pressed={active}
        aria-label={`${pull.name}, pity ${pityText(pull)}${pull.wish.undated ? "" : `, ${formatDate(pull.wish.time)}`}`}
        className="relative block h-full w-full"
        onClick={onPick}
        onPointerEnter={onPick}
        onFocus={onPick}
      >
        <span className="grow-column absolute inset-x-0 bottom-0 flex flex-col items-center" style={{ height }}>
          <span
            className={`absolute bottom-full flex flex-col items-center transition-transform ${active ? "-translate-y-1" : ""}`}
          >
            <span className="mb-0.5 rounded-sm bg-surface px-1 text-sm leading-tight font-semibold tabular-nums">{pityText(pull)}</span>
            <span className={`rounded-md p-0.75 ${outcomeFill(pull.outcome)}`}>
              <Portrait item={pull.item} name={pull.name} rarity={5} size={38} />
            </span>
          </span>
          <span className={`h-full w-2.5 ${outcomeFill(pull.outcome)} ${active ? "" : "opacity-60"}`} />
        </span>
      </button>
    </li>
  );
}
