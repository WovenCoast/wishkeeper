import { Overview } from "@/components/overview";

// The shell holds pages back until the browser has loaded its saved wishes.
export const instant = false;

export default function Page() {
  return <Overview />;
}
