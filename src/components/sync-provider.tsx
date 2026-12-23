"use client";

import { createAuthClient } from "better-auth/client";
import Dexie from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { db } from "@/lib/db";
import { connect, countLocal, disconnect, SignedOutError, syncNow } from "@/lib/sync";
import type { SyncOptions } from "@/server/auth";

export const authClient = createAuthClient();

const EDIT_DELAY = 1500;
const CHECK_EVERY = 60_000;

export interface SyncUser {
  id: string;
  email: string;
}

/**
 * "choose": signed in, but this browser already has wishes and hasn't been told what to do with them.
 * "expired": this browser was syncing, and the session has run out.
 */
export type SyncStatus = "off" | "choose" | "expired" | "syncing" | "synced" | "offline" | "error";

interface SyncState {
  /** How to sign in, null if the site doesn't offer sync, undefined until known. */
  options: SyncOptions | null | undefined;
  /** Null when signed out, undefined until checked. */
  user: SyncUser | null | undefined;
  status: SyncStatus;
  error?: string;
  syncedAt?: number;
  /** Looks up who's signed in, and starts syncing if it's clear whose history this is. */
  checkSession: () => Promise<void>;
  choose: (keepLocal: boolean) => Promise<void>;
  sync: () => Promise<void>;
  /** Signs out. Without `keepLocal`, the wishes are removed from this browser too. */
  leave: (keepLocal: boolean) => Promise<void>;
  /** Deletes the synced copy and its login. What's in this browser stays. */
  deleteSyncedCopy: () => Promise<void>;
}

const SyncContext = createContext<SyncState | null>(null);

export function useSync(): SyncState {
  const state = useContext(SyncContext);
  if (!state) throw new Error("useSync must be used inside SyncProvider");
  return state;
}

/** Syncs in the background once someone has signed in. Until then it does nothing but offer. */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<SyncOptions | null>();
  const [user, setUser] = useState<SyncUser | null>();
  const [state, setState] = useState<{ status: SyncStatus; error?: string; syncedAt?: number }>({ status: "off" });
  const owner = useLiveQuery(async () => (await db.settings.get("syncOwner"))?.value ?? null);
  const running = useRef<Promise<void>>(null);

  useEffect(() => {
    fetch("/api/sync/options")
      .then((res) => (res.ok ? res.json() : null))
      .then(setOptions, () => {});
  }, []);

  const run = useCallback(async (pull: boolean) => {
    // One at a time here, and one browser tab at a time through the lock.
    while (running.current) await running.current.catch(() => {});
    const attempt = async () => {
      if (pull) setState((s) => ({ ...s, status: "syncing", error: undefined }));
      await syncNow({ pull });
      setState({ status: "synced", syncedAt: Date.now() });
    };
    const work = Promise.resolve(navigator.locks.request("wishkeeper-sync", attempt)).then(() => {});
    running.current = work;
    try {
      await work;
    } catch (e) {
      if (e instanceof SignedOutError) {
        setUser(null);
        setState({ status: "expired" });
      } else if (e instanceof TypeError) setState((s) => ({ ...s, status: "offline" }));
      else setState((s) => ({ ...s, status: "error", error: (e as Error).message }));
      throw e;
    } finally {
      running.current = null;
    }
  }, []);

  const sync = useCallback(() => run(true).catch(() => {}), [run]);

  const checkSession = useCallback(async () => {
    const { data, error } = await authClient.getSession();
    const current = (await db.settings.get("syncOwner"))?.value;
    if (error) {
      setState((s) => ({ ...s, status: current ? "offline" : "off" }));
      return;
    }
    if (!data) {
      setUser(null);
      setState({ status: current ? "expired" : "off" });
      return;
    }
    const { id, email } = data.user;
    setUser({ id, email });
    if (current !== id) {
      const { accounts, wishes } = await countLocal();
      if (accounts + wishes > 0) return setState({ status: "choose" });
      await connect(id, true);
    }
    await sync();
  }, [sync]);

  const choose = async (keepLocal: boolean) => {
    if (!user) return;
    await connect(user.id, keepLocal);
    await sync();
  };

  const leave = async (keepLocal: boolean) => {
    // Unsent changes would be lost along with the local copy.
    if (!keepLocal && owner) await run(false);
    const { error } = await authClient.signOut();
    if (error) throw new Error("Signing out didn't work. Check your connection and try again.");
    await disconnect(keepLocal);
    setUser(null);
    setState({ status: "off" });
  };

  const deleteSyncedCopy = async () => {
    const { error } = await authClient.deleteUser();
    if (error) {
      throw new Error(
        error.code === "SESSION_EXPIRED"
          ? "For safety, sign out and in again first, then delete it."
          : "The synced copy couldn't be deleted. Try again in a minute.",
      );
    }
    await disconnect(true);
    setUser(null);
    setState({ status: "off" });
  };

  // A browser that was syncing before picks up where it left off.
  useEffect(() => {
    if (owner && user === undefined) void Promise.resolve().then(checkSession);
  }, [owner, user, checkSession]);

  const active = Boolean(owner && user && owner === user.id);
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const quietly = (pull: boolean) => run(pull).catch(() => {});
    const onChange = (parts: object) => {
      if (!Object.keys(parts).some((p) => /^idb:\/\/wishkeeper\/(wishes|accounts)\//.test(p))) return;
      clearTimeout(timer);
      timer = setTimeout(() => void quietly(false), EDIT_DELAY);
    };
    const onReturn = () => {
      if (document.visibilityState === "visible") void quietly(true);
    };
    const interval = setInterval(onReturn, CHECK_EVERY);
    Dexie.on("storagemutated", onChange);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("online", onReturn);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      Dexie.on("storagemutated").unsubscribe(onChange);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("online", onReturn);
    };
  }, [active, run]);

  return (
    <SyncContext value={{ options, user, ...state, checkSession, choose, sync, leave, deleteSyncedCopy }}>
      {children}
    </SyncContext>
  );
}
