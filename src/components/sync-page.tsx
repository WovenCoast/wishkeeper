"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { countLocal } from "@/lib/sync";
import { SignIn } from "./sign-in";
import { useSync, type SyncStatus } from "./sync-provider";
import { useNow } from "./tracker";
import { ErrorNote, PageTitle } from "./ui";

export function SyncPage() {
  const { options, user, status, checkSession } = useSync();
  const params = useSearchParams();

  // Signing in with Google and confirming an email both come back to this page.
  useEffect(() => {
    if (options) void Promise.resolve().then(checkSession);
  }, [options, checkSession]);

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle>Sync</PageTitle>
      {options === null ? (
        <p>This site doesn&apos;t offer sync. Your wishes stay in this browser, and Settings can save a backup.</p>
      ) : options === undefined || user === undefined ? (
        <p role="status" className="text-muted">
          Checking your account
        </p>
      ) : user ? (
        <div className="enter">{status === "choose" ? <Choose /> : <Connected />}</div>
      ) : (
        <div className="enter space-y-6">
          <p className="text-muted">
            {status === "expired"
              ? "You've been signed out. Sign in again to keep syncing. Everything is still in this browser."
              : "Optional. Sign in to see the same wishes on your phone and computer, and to keep a copy if this browser's data gets cleared."}
          </p>
          <ErrorNote>{linkError(params.get("error"))}</ErrorNote>
          <SignIn options={options} />
        </div>
      )}
    </div>
  );
}

/** Explains the error codes that sign-in links bring back in the address. */
function linkError(code: string | null): string | undefined {
  if (!code) return undefined;
  if (/token/i.test(code)) return "That link has expired or was already used. Sign in to get a new one.";
  if (/access_denied/i.test(code)) return "Google sign-in was cancelled.";
  if (/account_not_linked/i.test(code)) {
    return "That email already has a password here that was never confirmed. Use “Forgot your password?” to claim it first.";
  }
  return "Signing in didn't work. Try again.";
}

function Choose() {
  const { user, choose, leave } = useSync();
  const [local, setLocal] = useState<{ accounts: number; wishes: number }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void countLocal().then(setLocal);
  }, []);

  const pick = (action: () => Promise<void>) => () => {
    setBusy(true);
    void action().catch(() => setBusy(false));
  };

  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-bold">This browser already has wishes</h2>
        <p className="mt-1 text-muted">
          {local &&
            `${local.wishes.toLocaleString("en")} saved entries across ${local.accounts} game ${local.accounts === 1 ? "account" : "accounts"}. `}
          Are they yours, {user?.email}?
        </p>
      </div>
      <div className="space-y-3">
        <button className="btn btn-primary w-full" disabled={busy} onClick={pick(() => choose(true))}>
          Yes, combine them with my synced wishes
        </button>
        <button className="btn w-full" disabled={busy} onClick={pick(() => choose(false))}>
          No, replace them with my synced wishes
        </button>
        <button className="btn w-full" disabled={busy} onClick={pick(() => leave(true))}>
          Cancel and sign out
        </button>
      </div>
      <p className="text-sm text-muted">
        Replacing removes the wishes in this browser for good. If you&apos;re not sure,{" "}
        <Link href="/settings#data" className="underline">
          download a backup
        </Link>{" "}
        first.
      </p>
    </section>
  );
}

function Connected() {
  const { user, status, error, syncedAt, sync, leave, deleteSyncedCopy } = useSync();
  const now = useNow();
  const [asking, setAsking] = useState<"leave" | "delete">();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const act = (action: () => Promise<void>) => () => {
    setBusy(true);
    setProblem(undefined);
    action()
      .catch((e) =>
        setProblem(e instanceof TypeError ? "You seem to be offline. Try again later." : (e as Error).message),
      )
      .finally(() => {
        setBusy(false);
        setAsking(undefined);
      });
  };

  return (
    <div className="space-y-10">
      <section className="panel space-y-5 p-5 sm:p-6">
        <div>
          <p className="text-muted">Signed in as {user?.email}</p>
          <p className="text-xl font-bold" role="status">
            {statusText(status, syncedAt, now)}
          </p>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <p className="text-muted">
          Changes sync by themselves a moment after you make them, and other devices pick them up within a minute.
        </p>
        <button className="btn btn-primary" disabled={status === "syncing"} onClick={() => void sync()}>
          Sync now
        </button>
      </section>

      <section>
        <h2 className="mb-1 text-xl font-bold">Sign out</h2>
        {asking === "leave" ? (
          <div className="enter">
            <p className="mb-4 text-muted">
              Keep a copy of your wishes in this browser? Remove them if this isn&apos;t your own device.
            </p>
            <div className="flex flex-wrap gap-3">
              <button className="btn" disabled={busy} onClick={act(() => leave(true))}>
                Keep them here
              </button>
              <button className="btn btn-danger" disabled={busy} onClick={act(() => leave(false))}>
                Remove them from this browser
              </button>
              <button className="btn" disabled={busy} onClick={() => setAsking(undefined)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="mb-4 text-muted">
              Stops syncing this browser. Your synced copy and other devices stay as they are.
            </p>
            <button className="btn" onClick={() => setAsking("leave")}>
              Sign out
            </button>
          </>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-xl font-bold">Delete my synced copy</h2>
        <p className="mb-4 text-muted">
          Deletes your login and everything stored on the server. Wishes already on your devices stay there.
        </p>
        {asking === "delete" ? (
          <div className="enter flex flex-wrap gap-3">
            <button className="btn btn-danger" disabled={busy} onClick={act(deleteSyncedCopy)}>
              Delete it permanently
            </button>
            <button className="btn" disabled={busy} onClick={() => setAsking(undefined)}>
              Keep it
            </button>
          </div>
        ) : (
          <button className="btn btn-danger" onClick={() => setAsking("delete")}>
            Delete synced copy
          </button>
        )}
      </section>
      <ErrorNote>{problem}</ErrorNote>
    </div>
  );
}

export function statusText(status: SyncStatus, syncedAt: number | undefined, now: number): string {
  switch (status) {
    case "syncing":
      return "Syncing";
    case "synced": {
      const minutes = Math.floor((now - (syncedAt ?? now)) / 60_000);
      return minutes < 1 ? "Synced just now" : `Synced ${minutes} min ago`;
    }
    case "offline":
      return "Offline, will sync later";
    case "error":
      return "Sync isn't working";
    case "expired":
      return "Signed out, sync paused";
    case "choose":
      return "Sync needs an answer from you";
    case "off":
      return "Not syncing";
  }
}
