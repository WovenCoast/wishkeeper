"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { indexCatalog, type CatalogIndex } from "@/lib/catalog";
import { db } from "@/lib/db";
import { getServer } from "@/lib/servers";
import { computeStats, sortWishes, type AccountStats } from "@/lib/stats";
import type { Account, Catalog, Wish } from "@/lib/types";
import { usePlayers, type Players } from "./use-players";

const CATALOG_MAX_AGE = 3_600_000;

interface TrackerState {
  accounts: Account[];
  /** Null once loaded if no account has been added. */
  account: Account | null | undefined;
  /** Oldest first. */
  wishes: Wish[] | undefined;
  index: CatalogIndex | undefined;
  stats: AccountStats | undefined;
  tz: number;
  players: Players;
  catalogError: boolean;
  refreshCatalog: () => Promise<void>;
}

const TrackerContext = createContext<TrackerState | null>(null);

async function downloadCatalog() {
  const res = await fetch("/api/catalog");
  if (!res.ok) throw new Error("Catalogue request failed");
  const catalog = (await res.json()) as Catalog;
  await db.cache.put({ key: "catalog", fetchedAt: Date.now(), catalog });
}

export function TrackerProvider({ children }: { children: React.ReactNode }) {
  const saved = useLiveQuery(async () => {
    const [accounts, active] = await Promise.all([db.accounts.toArray(), db.settings.get("activeUid")]);
    return { accounts, account: accounts.find((a) => a.uid === active?.value) ?? accounts[0] ?? null };
  });
  const uid = saved?.account?.uid;
  const loaded = useLiveQuery(
    async () => (uid ? { uid, wishes: sortWishes(await db.wishes.where("uid").equals(uid).toArray()) } : undefined),
    [uid],
  );
  const cached = useLiveQuery(() => db.cache.get("catalog"));
  const [catalogError, setCatalogError] = useState(false);

  const refreshCatalog = useCallback(async () => {
    try {
      await downloadCatalog();
      setCatalogError(false);
    } catch {
      setCatalogError(true);
    }
  }, []);

  useEffect(() => {
    const refreshIfStale = async () => {
      if (document.visibilityState !== "visible") return;
      const current = await db.cache.get("catalog");
      if (!current || Date.now() - current.fetchedAt > CATALOG_MAX_AGE) await refreshCatalog();
    };
    void refreshIfStale();
    document.addEventListener("visibilitychange", refreshIfStale);
    window.addEventListener("online", refreshIfStale);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfStale);
      window.removeEventListener("online", refreshIfStale);
    };
  }, [refreshCatalog]);

  const catalog = cached?.catalog;
  const index = useMemo(() => catalog && indexCatalog(catalog), [catalog]);
  const account = saved?.account;
  const players = usePlayers(account);
  // After switching accounts the previous one's wishes linger for a moment.
  const wishes = loaded && loaded.uid === uid ? loaded.wishes : undefined;
  const tz = account ? getServer(account.server).tz : 8;
  const stats = useMemo(
    () => (account && wishes && index ? computeStats(wishes, account, index, tz) : undefined),
    [account, wishes, index, tz],
  );

  return (
    <TrackerContext
      value={{
        accounts: saved?.accounts ?? [],
        account,
        wishes,
        index,
        stats,
        tz,
        players,
        catalogError,
        refreshCatalog,
      }}
    >
      {children}
    </TrackerContext>
  );
}

/** Raw state, for the shell and anything that must work before an account exists. */
export function useTrackerState(): TrackerState {
  const state = useContext(TrackerContext);
  if (!state) throw new Error("useTrackerState must be used inside TrackerProvider");
  return state;
}

/** State for pages. The shell only renders them once everything has loaded. */
export function useTracker() {
  const state = useTrackerState();
  if (!state.account || !state.wishes || !state.index || !state.stats) {
    throw new Error("useTracker must be used inside a loaded AppShell");
  }
  return {
    ...state,
    account: state.account,
    wishes: state.wishes,
    index: state.index,
    stats: state.stats,
  };
}

const MINUTE = 60_000;
const subscribeToMinutes = (notify: () => void) => {
  const timer = setInterval(notify, MINUTE);
  return () => clearInterval(timer);
};

/** The current time, updated each minute. */
export function useNow(): number {
  return useSyncExternalStore(
    subscribeToMinutes,
    () => Math.floor(Date.now() / MINUTE) * MINUTE,
    () => 0,
  );
}
