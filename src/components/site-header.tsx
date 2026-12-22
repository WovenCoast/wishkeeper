"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Account } from "@/lib/types";
import { SlidingMark, type MarkPosition } from "./motion";
import { PlayerPlate } from "./player-plate";
import { Star } from "./ui";

const PAGES = [
  { href: "/", name: "Overview" },
  { href: "/characters", name: "Collection" },
  { href: "/history", name: "History" },
  { href: "/banners", name: "Banners" },
  { href: "/profile", name: "Profile" },
  { href: "/settings", name: "Settings" },
] as const;

/** Whether the page has scrolled away from the very top, without listening to every scroll. */
function useScrolled() {
  const top = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
    observer.observe(top.current!);
    return () => observer.disconnect();
  }, []);
  return { top, scrolled };
}

/** Stays at the top of the screen. Phones only get the player plate, since the rest is in the bottom bar. */
export function SiteHeader({ account }: { account: Account | null | undefined }) {
  const pathname = usePathname();
  const { top, scrolled } = useScrolled();
  const mark: MarkPosition = useRef(null);

  return (
    <>
      <div ref={top} className="absolute top-0 h-2 w-px" aria-hidden />
      <header className="site-header" data-scrolled={scrolled}>
        <div className="shell mx-auto flex max-w-6xl items-center gap-x-6 gap-y-1 py-2.5 md:flex-wrap md:py-3">
          <Link
            href="/"
            className={`flex shrink-0 items-center gap-2 font-display text-xl font-extrabold ${account ? "max-md:hidden" : ""}`}
          >
            <Star className="size-4 text-mark" />
            {/* The menu needs this room on small laptops to stay on one row. */}
            <span className={account ? "lg:max-xl:sr-only" : ""}>Wishkeeper</span>
          </Link>
          {account && (
            <>
              <div className="flex min-w-0 flex-1 items-center gap-2 md:ml-auto md:flex-none lg:order-3">
                <PlayerPlate key={account.uid} account={account} />
                <Link href="/add" className="btn btn-primary whitespace-nowrap max-md:hidden">
                  Add wishes
                </Link>
              </div>
              <nav aria-label="Main" className="flex w-full gap-1 max-md:hidden lg:w-auto">
                {PAGES.map((page) => {
                  const active = pathname === page.href;
                  return (
                    <Link
                      key={page.href}
                      href={page.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative px-2.5 py-2 font-medium whitespace-nowrap transition-colors ${
                        active ? "text-fg" : "text-muted hover:text-fg"
                      }`}
                    >
                      {page.name}
                      {active && <SlidingMark positionRef={mark} className="inset-x-0 bottom-0 h-0.5 bg-mark" />}
                    </Link>
                  );
                })}
              </nav>
            </>
          )}
        </div>
      </header>
    </>
  );
}
