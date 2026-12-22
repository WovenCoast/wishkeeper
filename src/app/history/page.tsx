import type { Metadata } from "next";
import { History } from "@/components/history";

export const metadata: Metadata = { title: "History" };

// The shell holds pages back until the browser has loaded its saved wishes.
export const instant = false;

export default function Page() {
  return <History />;
}
