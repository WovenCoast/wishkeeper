import type { Metadata } from "next";
import { Banners } from "@/components/banners";

export const metadata: Metadata = { title: "Banners" };

// The shell holds pages back until the browser has loaded its saved wishes.
export const instant = false;

export default function Page() {
  return <Banners />;
}
