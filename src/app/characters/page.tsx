import type { Metadata } from "next";
import { Collection } from "@/components/collection";

export const metadata: Metadata = { title: "Collection" };

// The shell holds pages back until the browser has loaded its saved wishes.
export const instant = false;

export default function Page() {
  return <Collection />;
}
