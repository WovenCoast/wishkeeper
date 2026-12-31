"use client";

import { useRef, useState } from "react";
import type { Outcome, Pull } from "@/lib/stats";
import type { Item } from "@/lib/types";
import { SlidingMark, type MarkPosition } from "./motion";

/** The four-pointed star the game uses for wishes. */
export function Star({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 16 16" className={className} style={style} fill="currentColor" aria-hidden>
      <path d="M8 0c.7 4.6 3.4 7.3 8 8-4.6.7-7.3 3.4-8 8-.7-4.6-3.4-7.3-8-8 4.6-.7 7.3-3.4 8-8Z" />
    </svg>
  );
}

export function iconUrl(icon: string): string {
  return `https://gi.yatta.moe/assets/UI/${icon}.png`;
}

const RARITY_FILL: Record<number, string> = { 5: "bg-five", 4: "bg-four", 3: "bg-three" };

export function Portrait({
  item,
  name,
  rarity,
  size = 40,
}: {
  item?: Item;
  name: string;
  rarity: number;
  size?: number;
}) {
  const [failed, setFailed] = useState<string>();
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded ${RARITY_FILL[rarity] ?? "bg-five"}`}
      style={{ width: size, height: size }}
    >
      {item && failed !== item.icon ? (
        // eslint-disable-next-line @next/next/no-img-element -- small remote icons, already sized
        <img
          src={iconUrl(item.icon)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(item.icon)}
        />
      ) : (
        <span className="font-bold text-white">{name[0]}</span>
      )}
    </span>
  );
}

const OUTCOMES: Record<Exclude<Outcome, "none">, { label: (roll: string) => string; fill: string; path: string }> = {
  won: { label: (roll) => `Won ${roll}`, fill: "bg-won", path: "M3 8.5 6.5 12 13 4.5" },
  lost: { label: (roll) => `Lost ${roll}`, fill: "bg-lost", path: "m4 4 8 8M12 4l-8 8" },
  guaranteed: { label: () => "Guaranteed", fill: "bg-guaranteed", path: "M8 2.5v6.5M8 12.5v.5" },
  radiance: { label: () => "Capturing Radiance", fill: "bg-radiance", path: "M8 2.5 9.6 6.4 13.5 8 9.6 9.6 8 13.5 6.4 9.6 2.5 8 6.4 6.4Z" },
  unknown: { label: () => "Won or guaranteed", fill: "bg-unknown", path: "M3.5 8h9" },
};

export function outcomeFill(outcome: Outcome): string {
  return outcome === "none" ? "bg-mark" : OUTCOMES[outcome].fill;
}

export function OutcomeTag({ outcome, roll }: { outcome: Outcome; roll?: string }) {
  if (outcome === "none") return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <OutcomeMark outcome={outcome} className="size-4" />
      {OUTCOMES[outcome].label(roll ?? "50/50")}
    </span>
  );
}

/** The tag's symbol on its own, for places too tight for words. */
export function OutcomeIcon({ outcome, roll }: { outcome: Outcome; roll?: string }) {
  if (outcome === "none") return null;
  return (
    <>
      <OutcomeMark outcome={outcome} className="size-6" />
      <span className="sr-only">{OUTCOMES[outcome].label(roll ?? "50/50")}</span>
    </>
  );
}

function OutcomeMark({ outcome, className }: { outcome: Exclude<Outcome, "none">; className: string }) {
  const { fill, path } = OUTCOMES[outcome];
  return (
    <span className={`grid place-items-center rounded-full ${fill} ${className}`}>
      <svg viewBox="0 0 16 16" className="size-5/8" fill="none" stroke="#fff" strokeWidth="2.5" aria-hidden>
        <path d={path} strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function pityText(pull: Pull): string {
  if (pull.pity === undefined) return "?";
  return pull.atLeast ? `${pull.pity}+` : String(pull.pity);
}

export function Tabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; name: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const mark: MarkPosition = useRef(null);
  return (
    <div role="group" aria-label={label} className="flex w-fit max-w-full overflow-x-auto rounded bg-raised p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`relative isolate min-h-9 px-2.5 font-medium whitespace-nowrap transition-colors sm:px-3 ${
            o.id === value ? "text-fg" : "text-muted hover:text-fg"
          }`}
        >
          {o.id === value && <SlidingMark positionRef={mark} className="inset-0 -z-10 rounded-sm bg-surface" />}
          {o.name}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-2xl font-semibold">{value}</dd>
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}

export function PageTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-extrabold">{children}</h1>
      {aside}
    </div>
  );
}

export function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} id={`${id}-label`} className="mb-1.5 block font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** Where the in-game wish history would turn to its next page. */
export function PageDivider({ page }: { page: number }) {
  return (
    <div className="flex items-center gap-3 text-xs text-muted">
      <span className="h-px flex-1 bg-muted" />
      Page {page}
    </div>
  );
}

export function ErrorNote({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-danger">
      {children}
    </p>
  );
}
