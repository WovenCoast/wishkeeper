"use client";

import Link from "next/link";
import { useState } from "react";
import { createBackup, db, deleteAccount, restoreBackup } from "@/lib/db";
import { POOLS } from "@/lib/pools";
import { getServer } from "@/lib/servers";
import type { Pool, StartingPoint } from "@/lib/types";
import { toUigf } from "@/lib/uigf";
import { AccountForm } from "./account-form";
import { BackgroundPicker } from "./background-picker";
import { statusText } from "./sync-page";
import { useSync } from "./sync-provider";
import { useNow, useTracker } from "./tracker";
import { ErrorNote, PageTitle } from "./ui";

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function Settings() {
  const { account } = useTracker();
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle>Settings</PageTitle>
      <div className="space-y-12">
        <StartingPoints key={account.uid} />
        <BackgroundPicker key={`background-${account.uid}`} />
        <SyncSection />
        <Data />
        <GameData />
        <section id="add-account" className="reveal">
          <h2 className="mb-4 text-xl font-bold">Add another account</h2>
          <AccountForm />
        </section>
        <DeleteAccount key={`delete-${account.uid}`} />
      </div>
    </div>
  );
}

function StartingPoints() {
  const { account } = useTracker();
  const pools = POOLS.filter((p) => p.id !== "beginner");

  function save(pool: Pool, point: StartingPoint | undefined) {
    const start = { ...account.start };
    if (point) start[pool] = point;
    else delete start[pool];
    void db.accounts.update(account.uid, { start });
  }

  return (
    <section id="starting-point" className="reveal">
      <h2 className="mb-1 text-xl font-bold">Starting point</h2>
      <p className="mb-4 max-w-prose text-muted">
        Where your pity stood just before your oldest recorded wish. Enter 0 if your history goes back to your very
        first pull. Leave it empty if you don&apos;t know, and the first 5★ will be shown as a minimum.
      </p>
      <ul className="divide-y divide-line border-y border-line">
        {pools.map((p) => {
          const point = account.start?.[p.id];
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
              <label htmlFor={`start-${p.id}`} className="w-28 font-medium">
                {p.name}
              </label>
              <input
                id={`start-${p.id}`}
                type="number"
                min={0}
                max={p.hardPity - 1}
                placeholder="Unknown"
                className="field w-32"
                defaultValue={point?.pity ?? ""}
                onBlur={(e) => {
                  const value = e.target.value;
                  if (value === "") return save(p.id, undefined);
                  const pity = Math.min(p.hardPity - 1, Math.max(0, Math.round(Number(value))));
                  e.target.value = String(pity);
                  save(p.id, { pity, guaranteed: point?.guaranteed ?? false });
                }}
              />
              {p.roll && point && (
                <label className="flex items-center gap-2">
                  <input
                    id={`start-guaranteed-${p.id}`}
                    type="checkbox"
                    className="size-4 accent-(--accent)"
                    checked={point.guaranteed}
                    onChange={(e) => save(p.id, { ...point, guaranteed: e.target.checked })}
                  />
                  Next 5★ was guaranteed
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SyncSection() {
  const { options, user, status, syncedAt } = useSync();
  const now = useNow();
  if (!options) return null;
  return (
    <section className="reveal">
      <h2 className="mb-1 text-xl font-bold">Sync</h2>
      <p className="mb-4 max-w-prose text-muted">
        {user || status === "expired"
          ? `${statusText(status, syncedAt, now)}.`
          : "Sign in to keep the same wishes on all your devices. It's optional, and the site works the same without it."}
      </p>
      <Link href="/sync" className="btn">
        {user ? "Manage sync" : "Set up sync"}
      </Link>
    </section>
  );
}

function Data() {
  const { account, wishes } = useTracker();
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const { user } = useSync();
  const typed = wishes.filter((w) => w.source === "manual").length;

  async function restore(file: File | undefined) {
    if (!file) return;
    setError(undefined);
    setMessage(undefined);
    try {
      const backup = await restoreBackup(JSON.parse(await file.text()));
      setMessage(`Restored ${backup.wishes.length.toLocaleString("en")} wishes.`);
    } catch (e) {
      setError(e instanceof SyntaxError ? "That file isn't valid JSON." : (e as Error).message);
    }
  }

  return (
    <section id="data" className="reveal">
      <h2 className="mb-1 text-xl font-bold">Your data</h2>
      <p className="mb-4 max-w-prose text-muted">
        {user
          ? "Everything is stored in this browser and in your synced copy. A backup file protects you from deleting something by mistake."
          : "Everything is stored in this browser. Clearing site data deletes it, so keep a backup. Use the same file to move to another device."}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          className="btn btn-primary"
          onClick={async () =>
            download(`wishkeeper-backup-${new Date().toISOString().slice(0, 10)}.json`, await createBackup())
          }
        >
          Download backup
        </button>
        <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
          Restore backup
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              void restore(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button
          className="btn"
          onClick={() => download(`uigf-${account.uid}.json`, toUigf(account, wishes, Date.now()))}
        >
          Export as UIGF
        </button>
      </div>
      {typed > 0 && (
        <p className="mt-3 text-sm text-muted">
          UIGF files work in other trackers but can&apos;t include the {typed} {typed === 1 ? "entry" : "entries"} you
          typed in.
        </p>
      )}
      <div className="mt-3">
        <p role="status">{message}</p>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </section>
  );
}

function GameData() {
  const { index, refreshCatalog, catalogError } = useTracker();
  const [busy, setBusy] = useState(false);
  const { items, banners, updatedAt } = index.catalog;
  const characters = items.filter((i) => i.kind === "character").length;
  const latest = banners.reduce((a, b) => (b.start.wall > a.start.wall ? b : a));

  return (
    <section className="reveal">
      <h2 className="mb-1 text-xl font-bold">Characters and banners</h2>
      <p className="mb-4 max-w-prose text-muted">
        Checked for updates every hour. You have {characters} characters, {items.length - characters} weapons and
        banners up to version {latest.version}, last updated {new Date(updatedAt).toLocaleString("en-GB")}.
      </p>
      <button
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await refreshCatalog();
          setBusy(false);
        }}
      >
        {busy ? "Checking" : "Check now"}
      </button>
      {catalogError && (
        <div className="mt-3">
          <ErrorNote>The update didn&apos;t download. Your saved copy still works.</ErrorNote>
        </div>
      )}
    </section>
  );
}

function DeleteAccount() {
  const { account, wishes } = useTracker();
  const { user } = useSync();
  const [confirming, setConfirming] = useState(false);
  const label = account.nickname || account.uid;

  return (
    <section className="reveal">
      <h2 className="mb-1 text-xl font-bold">Delete this account</h2>
      <p className="mb-4 max-w-prose text-muted">
        Removes {label} ({getServer(account.server).name}) and its {wishes.length.toLocaleString("en")} saved entries
        {user ? " from every device you sync" : " from this browser"}. Your game account isn&apos;t affected.
      </p>
      {confirming ? (
        <div className="enter flex flex-wrap gap-3">
          <button className="btn btn-danger" onClick={() => void deleteAccount(account.uid)}>
            Delete {label} permanently
          </button>
          <button className="btn" onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <button className="btn btn-danger" onClick={() => setConfirming(true)}>
          Delete account
        </button>
      )}
    </section>
  );
}
