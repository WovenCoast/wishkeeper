"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps, type RefObject } from "react";

/*
 * Every animation here and in globals.css only touches opacity and transform. The graphics card
 * handles those on its own, so nothing is laid out or repainted while they run.
 */

const EASE_OUT = "cubic-bezier(0.2, 0.8, 0.2, 1)";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pages from left to right, as the menus list them. */
const PAGE_ORDER = ["/", "/characters", "/add", "/history", "/banners", "/profile", "/settings", "/sync"];

/** Slides each new page in from the side its menu item is on. */
export function usePageTransition(pathname: string): RefObject<HTMLElement | null> {
  const page = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  useLayoutEffect(() => {
    const from = PAGE_ORDER.indexOf(previous.current);
    const to = PAGE_ORDER.indexOf(pathname);
    previous.current = pathname;
    if (from === to || reducedMotion()) return;
    page.current?.animate(
      [{ opacity: 0, transform: `translateX(${to > from ? 32 : -32}px)` }, { opacity: 1, transform: "none" }],
      { duration: 280, easing: EASE_OUT },
    );
  }, [pathname]);
  return page;
}

/** Keeps its content around after closing, just long enough to animate out. */
export function Presence({ open, className = "", ...props }: ComponentProps<"div"> & { open: boolean }) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  if (!mounted) return null;
  return (
    <div
      {...props}
      className={`unfold ${className}`}
      data-state={open ? "open" : "closed"}
      inert={!open}
      onAnimationEnd={(e) => {
        if (!open && e.target === e.currentTarget) setMounted(false);
      }}
    />
  );
}

/** Where a group's mark last was, shared by the items it moves between. */
export type MarkPosition = RefObject<{ left: number; width: number } | null>;

/**
 * Highlights the active item of a menu. Rendered inside that item, it starts from where the
 * previous item's mark was and glides over. The item has to be positioned.
 */
export function SlidingMark({ positionRef, className }: { positionRef: MarkPosition; className: string }) {
  const mark = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const { offsetLeft: left, offsetWidth: width } = mark.current!.parentElement!;
    const from = positionRef.current;
    positionRef.current = { left, width };
    if (!from || !width || from.left === left || reducedMotion()) return;
    mark.current!.animate(
      [{ transform: `translateX(${from.left - left}px) scaleX(${from.width / width})` }, { transform: "none" }],
      { duration: 280, easing: EASE_OUT },
    );
  }, [positionRef]);
  return <span ref={mark} className={`pointer-events-none absolute origin-left ${className}`} aria-hidden />;
}
