"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { SlidingMark, type MarkPosition } from "./motion";

const TABS = [
  { href: "/", name: "Overview", icon: "M12 3c.9 5.200 3.800 8.100 9 9-5.200.900-8.100 3.800-9 9-.900-5.200-3.800-8.100-9-9 5.200-.900 8.100-3.800 9-9Z" },
  { href: "/characters", name: "Collection", icon: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" },
  { href: "/history", name: "History", icon: "M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM12 7.500V12l3 2" },
  { href: "/banners", name: "Banners", icon: "M6 3h12v18l-6-4-6 4z" },
] as const;

/** Navigation for phones, within thumb reach. Profile and Settings are in the player card instead. */
export function BottomBar() {
  const pathname = usePathname();
  const mark: MarkPosition = useRef(null);
  const tab = ({ href, name, icon }: (typeof TABS)[number]) => {
    const active = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`relative flex flex-col items-center justify-center gap-1 text-xs font-medium ${active ? "text-fg" : "text-muted"}`}
      >
        <svg
          viewBox="0 0 24 24"
          className={`size-6 ${active ? "tab-pop fill-mark/30 stroke-mark" : "fill-none stroke-current"}`}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d={icon} />
        </svg>
        {name}
        {active && <SlidingMark positionRef={mark} className="inset-x-4 -top-px h-0.5 rounded-full bg-mark" />}
      </Link>
    );
  };

  return (
    <nav aria-label="Main" className="bottom-bar">
      {TABS.slice(0, 2).map(tab)}
      <Link
        href="/add"
        aria-label="Add wishes"
        aria-current={pathname === "/add" ? "page" : undefined}
        className="grid size-15 -translate-y-5 place-items-center place-self-center rounded-full border-4 border-bg bg-accent text-accent-fg transition-transform active:scale-95"
      >
        <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </Link>
      {TABS.slice(2).map(tab)}
    </nav>
  );
}
