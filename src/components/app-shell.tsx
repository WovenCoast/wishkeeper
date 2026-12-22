"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Backdrop } from "./backdrop";
import { BottomBar } from "./bottom-bar";
import { usePageTransition } from "./motion";
import { Onboarding } from "./onboarding";
import { SiteHeader } from "./site-header";
import { useTrackerState } from "./tracker";

function useServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
    }
  }, []);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  useServiceWorker();
  const { account, stats, index, players, catalogError, refreshCatalog } = useTrackerState();
  const page = usePageTransition(usePathname());
  const card = account && (account.background ?? players.profiles.get(account.uid)?.profile.nameCard);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip" data-backdrop={card ? "" : undefined}>
      {card && <Backdrop key={card} card={card} />}
      <SiteHeader account={account} />

      <main ref={page} className="shell mx-auto w-full max-w-6xl flex-1 py-6">
        {account === null ? (
          <Onboarding />
        ) : stats ? (
          children
        ) : catalogError && !index ? (
          <div className="py-20 text-center">
            <p className="mb-4">The character and banner list couldn&apos;t be downloaded. Check your connection.</p>
            <button className="btn" onClick={() => void refreshCatalog()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="py-20 text-center text-muted" role="status">
            Loading your wishes
          </p>
        )}
      </main>

      <footer className={`shell mx-auto w-full max-w-6xl text-sm text-muted ${account ? "max-md:pb-26" : ""}`}>
        <p className="border-t border-line py-6">
          Fan-made and not affiliated with HoYoverse. Your wish history is stored in this browser. Item data from{" "}
          <a className="underline" href="https://gi.yatta.moe">
            Project Amber
          </a>
          , player profiles from{" "}
          <a className="underline" href="https://enka.network">
            Enka.Network
          </a>
          .
        </p>
      </footer>
      {account && <BottomBar />}
    </div>
  );
}
