"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addAccount, restoreBackup } from "@/lib/db";
import { sampleAccount, sampleWishes } from "@/lib/sample";
import { AccountForm } from "./account-form";
import { useSync } from "./sync-provider";
import { useTrackerState } from "./tracker";
import { ErrorNote, outcomeFill } from "./ui";

export function Onboarding() {
  const router = useRouter();
  const { index } = useTrackerState();
  const { options } = useSync();
  const [error, setError] = useState<string>();

  async function openSample() {
    if (!index) return;
    const now = Date.now();
    await addAccount(sampleAccount(now), sampleWishes(index, now));
    router.push("/");
  }

  async function restore(file: File | undefined) {
    if (!file) return;
    try {
      await restoreBackup(JSON.parse(await file.text()));
    } catch (e) {
      setError(e instanceof SyntaxError ? "That file isn't valid JSON." : (e as Error).message);
    }
  }

  return (
    <div className="grid items-start gap-10 py-6 lg:grid-cols-2 lg:gap-16 lg:py-14">
      <div>
        <h1 className="mb-4 text-4xl leading-tight font-extrabold sm:text-5xl">Know the pity behind every 5★</h1>
        <p className="mb-8 max-w-prose text-lg text-muted">
          Import your wishes or type them in. See how many pulls each character took, how your 50/50s went, and how far
          you are from the next one.
        </p>
        <ExamplePulls />
      </div>
      <div className="panel p-5 sm:p-7">
        <h2 className="mb-1 text-2xl font-bold">Add your account</h2>
        <p className="mb-5 text-muted">No sign-in needed. Your history is saved in this browser.</p>
        <AccountForm onAdded={() => router.push("/add")} />
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-5">
          <button className="font-medium underline" disabled={!index} onClick={() => void openSample()}>
            Try it with sample data
          </button>
          {options && (
            <Link href="/sync" className="font-medium underline">
              Sign in to synced wishes
            </Link>
          )}
          <label className="cursor-pointer font-medium underline focus-within:outline-2 focus-within:outline-accent">
            Restore a backup
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => void restore(e.target.files?.[0])}
            />
          </label>
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </div>
  );
}

const EXAMPLES = [
  { name: "Furina", pity: 77, outcome: "guaranteed", text: "Guaranteed" },
  { name: "Qiqi", pity: 74, outcome: "lost", text: "Lost 50/50" },
  { name: "Nahida", pity: 23, outcome: "won", text: "Won 50/50" },
] as const;

function ExamplePulls() {
  return (
    <figure>
      <ul className="space-y-4">
        {EXAMPLES.map((e) => (
          <li key={e.name}>
            <div className="mb-1.5 flex justify-between">
              <span className="font-semibold">{e.name}</span>
              <span>
                <span className="text-muted">{e.text} at </span>
                <span className="font-semibold tabular-nums">{e.pity}</span>
              </span>
            </div>
            <div className="h-2.5 bg-raised">
              <div
                className={`h-full rounded-r ${outcomeFill(e.outcome)}`}
                style={{ width: `${(e.pity / 90) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-sm text-muted">Example pulls. Bars run to the 90-pull hard pity.</figcaption>
    </figure>
  );
}
