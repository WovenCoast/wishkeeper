"use client";

import { useState } from "react";
import { bannersAt } from "@/lib/catalog";
import { db, newManualId } from "@/lib/db";
import { HISTORY_PAGE } from "@/lib/history-pages";
import { BANNER_NAMES, poolOf } from "@/lib/pools";
import { tenPull } from "@/lib/reorder";
import { msToWall } from "@/lib/time";
import type { BannerType, Item } from "@/lib/types";
import { ItemSelect } from "./item-select";
import { useNow, useTracker } from "./tracker";
import { ErrorNote, Field, PageDivider } from "./ui";

const EMPTY = Array<string>(10).fill("");

/** Ten results at once, stamped with the current time and listed like the in-game wish history. */
export function TenPull({
  type,
  types,
  onType,
  onClose,
}: {
  type: BannerType;
  types: BannerType[];
  onType: (type: BannerType) => void;
  /** Called with a summary once saved, or with nothing when cancelled. */
  onClose: (added?: string) => void;
}) {
  const { account, index, tz, wishes } = useTracker();
  const now = useNow();
  const [slots, setSlots] = useState(EMPTY);
  const [error, setError] = useState<string>();

  const choices = index.catalog.items.filter((i) => i.rarity >= 4);
  const featured = bannersAt(index.catalog.banners, now, tz)
    .filter((b) => b.type === type)
    .flatMap((b) => [...b.five, ...b.four]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const results = slots.map((id): Item | null => index.byId.get(id) ?? null);
    const latest = wishes.findLast((w) => w.source === "manual" && poolOf(w.type) === poolOf(type));
    const added = tenPull(
      results,
      { uid: account.uid, type, time: msToWall(Date.now(), tz), after: latest?.time },
      newManualId,
    );
    try {
      await db.wishes.bulkAdd(added);
    } catch {
      return setError("The ten-pull couldn't be saved. Try again.");
    }
    const names = results.flatMap((i) => (i ? [i.name] : []));
    const duds = results.length - names.length;
    onClose(`Added a ten-pull: ${[...names, ...(duds ? [`${duds} × 3★`] : [])].join(", ")}.`);
  }

  return (
    <form onSubmit={save} className="enter panel space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-bold">Ten-pull right now</h2>
        <p className="text-sm text-muted">
          Fill it in like the wish history shows it: your last pull at the top. Leave the 3★s as they are.
        </p>
      </div>
      <Field label="Banner type" id="ten-type">
        <select
          id="ten-type"
          className="field sm:max-w-72"
          value={type}
          onChange={(e) => onType(e.target.value as BannerType)}
        >
          {types.map((t) => (
            <option key={t} value={t}>
              {BANNER_NAMES[t]}
            </option>
          ))}
        </select>
      </Field>
      <ol className="space-y-2">
        {slots.map((value, i) => (
          <li key={i} className="space-y-2">
            {i === HISTORY_PAGE && <PageDivider page={2} />}
            <div className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-3">
              <label id={`ten-${i}-label`} htmlFor={`ten-${i}`} className="text-right text-muted tabular-nums">
                <span className="sr-only">Pull </span>
                {i + 1}
              </label>
              <ItemSelect
                id={`ten-${i}`}
                labelId={`ten-${i}-label`}
                items={choices}
                featured={featured}
                placeholder="3★"
                value={value}
                onChange={(id) => setSlots((current) => current.with(i, id))}
              />
            </div>
          </li>
        ))}
      </ol>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-3">
        <button className="btn btn-primary">Add all 10</button>
        <button type="button" className="btn" onClick={() => onClose()}>
          Cancel
        </button>
      </div>
    </form>
  );
}
