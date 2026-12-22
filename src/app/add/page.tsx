import type { Metadata } from "next";
import { AddWishes } from "@/components/add-wishes";

export const metadata: Metadata = { title: "Add wishes" };

// The shell holds pages back until the browser has loaded its saved wishes.
export const instant = false;

export default function Page() {
  return <AddWishes />;
}
