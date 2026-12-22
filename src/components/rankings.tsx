"use client";

import { useState } from "react";
import { parseRankings, rankingsUrl, topPercent, type Ranking } from "@/lib/akasha";
import { db } from "@/lib/db";
import { useTracker } from "./tracker";
import { ErrorNote, Field, Portrait } from "./ui";

export function Rankings({ uid, saved }: { uid: string; saved?: { savedAt: number; list: Ranking[] } }) {
  const { index } = useTracker();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();

  async function read(text: string) {
    setError(undefined);
    if (!text.trim()) return;
    try {
      await db.profiles.update(uid, { rankings: { savedAt: Date.now(), list: parseRankings(text, uid) } });
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section>
      <h2 className="mb-1 text-xl font-bold">Damage rankings</h2>
      <p className="mb-4 max-w-prose text-sm text-muted">
        How your showcase builds place on Akasha&apos;s leaderboards.
        {saved && ` Copied on ${new Date(saved.savedAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}.`}
      </p>
      {saved && (
        <div className="panel relative mb-4 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="th">Character</th>
                <th className="th">Leaderboard</th>
                <th className="th text-right!">Damage</th>
                <th className="th text-right!">Place</th>
                <th className="th text-right!">Standing</th>
              </tr>
            </thead>
            <tbody>
              {saved.list.map((r) => {
                const item = index.byId.get(r.characterId);
                return (
                  <tr key={r.characterId}>
                    <td className="td">
                      <span className="flex items-center gap-3">
                        <Portrait item={item} name={r.name} rarity={item?.rarity ?? 5} />
                        <span className="font-semibold">{r.name}</span>
                      </span>
                    </td>
                    <td className="td min-w-56">
                      {r.category}
                      <span className="block text-sm text-muted">
                        {[r.weapon, r.variant].filter(Boolean).join(", ")}
                      </span>
                    </td>
                    <td className="td text-right tabular-nums">{r.damage.toLocaleString("en")}</td>
                    <td className="td text-right whitespace-nowrap tabular-nums">
                      {r.position.toLocaleString("en")}{" "}
                      <span className="text-muted">of {r.outOf.toLocaleString("en")}</span>
                    </td>
                    <td className="td text-right font-semibold whitespace-nowrap">{topPercent(r)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {open ? (
        <div className="enter max-w-2xl space-y-4">
          <p>Akasha only shows this data to people, not to other sites, so it has to be copied across by hand.</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              <a className="font-medium underline" href={rankingsUrl(uid)} target="_blank" rel="noreferrer">
                Open your Akasha data
              </a>
              . Akasha may check that you&apos;re human first, then you&apos;ll see a page of plain text.
            </li>
            <li>Select everything with Ctrl+A and copy it. In Firefox, press the Copy button at the top instead.</li>
            <li>Paste it here.</li>
          </ol>
          <Field label="Akasha data" id="akasha-data">
            <textarea
              id="akasha-data"
              className="field font-mono text-sm"
              rows={3}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => void read(e.target.value)}
            />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button className="btn" onClick={() => setOpen(true)}>
            {saved ? "Update rankings" : "Add my rankings"}
          </button>
          <a className="btn" href={`https://akasha.cv/profile/${uid}`} target="_blank" rel="noreferrer">
            Open Akasha profile
          </a>
        </div>
      )}
    </section>
  );
}
