import type { Metadata } from "next";
import { Suspense } from "react";
import { SyncPage } from "@/components/sync-page";

export const metadata: Metadata = { title: "Sync" };

export default function Page() {
  // The address can carry a code from an email or Google, which is only known in the browser.
  return (
    <Suspense>
      <SyncPage />
    </Suspense>
  );
}
