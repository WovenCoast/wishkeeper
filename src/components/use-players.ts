import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";
import { db, type CachedProfile } from "@/lib/db";
import { keepOldBuilds } from "@/lib/player";
import type { Account } from "@/lib/types";

const MAX_AGE = 10 * 60_000;

async function download(uid: string) {
  const res = await fetch(`/api/player?uid=${uid}`);
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.error ?? "The profile couldn't be loaded. Try again in a minute.");
  await db.transaction("rw", db.accounts, db.profiles, async () => {
    // The account may have been deleted while this was loading.
    if (!(await db.accounts.get(uid))) return;
    const saved = await db.profiles.get(uid);
    await db.profiles.put({ ...saved, uid, fetchedAt: Date.now(), profile: keepOldBuilds(body, saved?.profile) });
  });
}

export interface Players {
  /** Saved public profiles by UID. */
  profiles: Map<string, CachedProfile>;
  busy: boolean;
  error?: string;
  /** Reloads the active account's profile. */
  refresh: () => Promise<void>;
}

/** Keeps the active account's public profile fresh in the background. */
export function usePlayers(account: Account | null | undefined): Players {
  const uid = account && !account.sample ? account.uid : undefined;
  const saved = useLiveQuery(() => db.profiles.toArray());
  const [status, setStatus] = useState<{ uid: string; busy: boolean; error?: string }>();

  const refresh = useCallback(async () => {
    if (!uid) return;
    setStatus({ uid, busy: true });
    let error: string | undefined;
    try {
      await download(uid);
    } catch (e) {
      error = e instanceof TypeError ? "You seem to be offline." : (e as Error).message;
    }
    // Another account may have been picked since, with its own status.
    setStatus((current) => (current?.uid === uid ? { uid, busy: false, error } : current));
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    void db.profiles.get(uid).then((profile) => {
      if (!profile || Date.now() - profile.fetchedAt > MAX_AGE) return refresh();
    });
  }, [uid, refresh]);

  const current = status?.uid === uid ? status : undefined;
  return {
    profiles: new Map(saved?.map((p) => [p.uid, p])),
    busy: current?.busy ?? false,
    error: current?.error,
    refresh,
  };
}
