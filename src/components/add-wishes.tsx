"use client";

import Link from "next/link";
import { useState } from "react";
import { planImport, saveImport, type ImportPlan } from "@/lib/db";
import { ImportFile } from "./import-file";
import { ImportLink } from "./import-link";
import { ManualEntry } from "./manual-entry";
import { useTracker } from "./tracker";
import { PageTitle, Tabs } from "./ui";
import { useRememberedTab } from "./use-remembered-tab";
import type { Wish } from "@/lib/types";

const METHODS = [
  { id: "link", name: "Import with a link" },
  { id: "file", name: "Import a file" },
  { id: "manual", name: "Type them in" },
] as const;

export function AddWishes() {
  const { account, wishes } = useTracker();
  const [method, setMethod] = useRememberedTab("add-wishes", METHODS);
  const [review, setReview] = useState<{ plan: ImportPlan; skipped: number }>();

  const startReview = (incoming: Wish[], skipped = 0) => setReview({ plan: planImport(incoming, wishes), skipped });

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle>Add wishes</PageTitle>
      {review ? (
        <Review key={account.uid} {...review} uid={account.uid} onClose={() => setReview(undefined)} />
      ) : (
        <>
          <div className="mb-7">
            <Tabs label="How to add wishes" options={[...METHODS]} value={method} onChange={setMethod} />
          </div>
          <div key={method} className="enter">
            {method === "link" && <ImportLink key={account.uid} onLoaded={startReview} />}
            {method === "file" && <ImportFile key={account.uid} onLoaded={startReview} />}
            {method === "manual" && <ManualEntry key={account.uid} />}
          </div>
        </>
      )}
    </div>
  );
}

function Review({
  plan,
  skipped,
  uid,
  onClose,
}: {
  plan: ImportPlan;
  skipped: number;
  uid: string;
  onClose: () => void;
}) {
  const [replace, setReplace] = useState(true);
  const [saved, setSaved] = useState(false);
  const overlaps = plan.overlapping.length;

  if (saved) {
    return (
      <div role="status">
        <h2 className="mb-2 text-xl font-bold">
          Added {plan.newCount.toLocaleString("en")} {plan.newCount === 1 ? "wish" : "wishes"}
        </h2>
        <p className="mb-5 text-muted">
          HoYoverse only keeps about a year of history, so come back now and then to save new pulls before they expire.
        </p>
        <Link href="/" className="btn btn-primary">
          See your stats
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h2 className="mb-2 text-xl font-bold">
        {plan.newCount === 0
          ? "You're up to date"
          : `Found ${plan.newCount.toLocaleString("en")} new ${plan.newCount === 1 ? "wish" : "wishes"}`}
      </h2>
      <div className="mb-5 space-y-2 text-muted">
        <p>{(plan.wishes.length - plan.newCount).toLocaleString("en")} were already saved.</p>
        {skipped > 0 && <p>{skipped} rows were skipped because they had no record ID, date or known item.</p>}
      </div>
      {overlaps > 0 && (
        <label className="mb-5 flex items-start gap-3">
          <input
            id="replace-manual"
            type="checkbox"
            className="mt-1 size-4 accent-(--accent)"
            checked={replace}
            onChange={(e) => setReplace(e.target.checked)}
          />
          <span>
            Replace {overlaps} {overlaps === 1 ? "entry" : "entries"} you typed in for the same dates. Keeping both
            would count those pulls twice.
          </span>
        </label>
      )}
      <div className="flex gap-3">
        <button
          className="btn btn-primary"
          onClick={() => void saveImport(uid, plan, replace).then(() => setSaved(true))}
        >
          Save wishes
        </button>
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
