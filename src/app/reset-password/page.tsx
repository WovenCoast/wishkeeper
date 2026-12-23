import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPassword } from "@/components/reset-password";

export const metadata: Metadata = { title: "New password", referrer: "no-referrer" };

export default function Page() {
  // The address can carry a code from an email or Google, which is only known in the browser.
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}
