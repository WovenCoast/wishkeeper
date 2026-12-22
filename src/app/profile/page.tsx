import type { Metadata } from "next";
import { Profile } from "@/components/profile";

export const metadata: Metadata = { title: "Profile" };

// The shell holds pages back until the browser has loaded its saved wishes.
export const instant = false;

export default function Page() {
  return <Profile />;
}
