"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import type { NameCard } from "@/lib/types";
import { Presence } from "./motion";
import { nameCardUrl } from "./player-plate";
import { useTracker } from "./tracker";
import { ErrorNote, iconUrl, Tabs } from "./ui";

const GROUPS = [
  { id: "all", name: "All", types: null },
  { id: "characters", name: "Characters", types: ["bond"] },
  { id: "battlePass", name: "Battle Pass", types: ["battlePass"] },
  { id: "achievements", name: "Achievements", types: ["achievement"] },
  { id: "other", name: "Other", types: ["event", "reputation", "other"] },
] as const;

type Group = (typeof GROUPS)[number]["id"];

/** Swaps the namecard behind the site for any other one in the game, or back to the player's own. */
export function BackgroundPicker() {
  const { account, players } = useTracker();
  const [open, setOpen] = useState(false);
  const own = players.profiles.get(account.uid)?.profile.nameCard;
  const current = account.background ?? own;
  const custom = account.background !== undefined;

  const pick = (background: string | undefined) => void db.accounts.update(account.uid, { background });

  return (
    <section id="background" className="reveal">
      <h2 className="mb-1 text-xl font-bold">Site background</h2>
      <p className="mb-4 max-w-prose text-muted">
        Any namecard in the game, even ones you don&apos;t own. This only changes how the site looks for you.
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        {current && (
          // eslint-disable-next-line @next/next/no-img-element -- remote art, already sized
          <img
            src={nameCardUrl(current)}
            alt=""
            width={210}
            height={100}
            className="rounded-md border-2 border-mark object-cover"
          />
        )}
        <div className="space-y-3">
          <p>
            {custom
              ? "Using a namecard you picked."
              : own
                ? "Using your in-game namecard."
                : "No background yet, because there's no in-game namecard to use."}
          </p>
          <div className="flex flex-wrap gap-3">
            <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? "Done" : "Pick a namecard"}
            </button>
            {custom && (
              <button className="btn" onClick={() => pick(undefined)}>
                {own ? "Reset to my in-game namecard" : "Remove background"}
              </button>
            )}
          </div>
        </div>
      </div>
      <Presence open={open} className="origin-top">
        <CardGrid current={current} onPick={pick} />
      </Presence>
    </section>
  );
}

/** Loads the list the first time the picker opens. */
function useNameCards() {
  const [cards, setCards] = useState<NameCard[]>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/namecards", { signal: abort.signal })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        setCards(body);
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        setError(e instanceof TypeError ? "You seem to be offline." : (e as Error).message);
      });
    return () => abort.abort();
  }, [attempt]);

  const retry = () => {
    setError(undefined);
    setAttempt(attempt + 1);
  };
  return { cards, error, retry };
}

function CardGrid({ current, onPick }: { current?: string; onPick: (card: string) => void }) {
  const { cards, error, retry } = useNameCards();
  const [group, setGroup] = useState<Group>("all");
  const [search, setSearch] = useState("");

  if (error) {
    return (
      <div className="mt-5 space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <button className="btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }
  if (!cards) {
    return (
      <p role="status" className="mt-5 text-muted">
        Loading namecards
      </p>
    );
  }

  const types: readonly string[] | null = GROUPS.find((g) => g.id === group)!.types;
  const query = search.trim().toLowerCase();
  const matches = cards.filter((c) => (!types || types.includes(c.type)) && c.name.toLowerCase().includes(query));

  return (
    <div className="mt-5 space-y-3">
      <Tabs
        label="Namecard type"
        options={GROUPS.map(({ id, name }) => ({ id, name }))}
        value={group}
        onChange={setGroup}
      />
      <input
        id="namecard-search"
        type="search"
        aria-label="Search namecards"
        placeholder="Search, like Hu Tao"
        className="field"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {matches.length === 0 ? (
        <p className="py-6 text-muted">No namecards match.</p>
      ) : (
        <ul className="panel grid max-h-112 grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3 overflow-y-auto p-3">
          {matches.map((c) => (
            <li key={c.card}>
              <button
                aria-pressed={c.card === current}
                title={c.name}
                onClick={() => onPick(c.card)}
                className="block w-full rounded-md p-1 text-left hover:bg-raised aria-pressed:bg-raised aria-pressed:outline-2 aria-pressed:outline-mark"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- small remote thumbnail */}
                <img
                  src={iconUrl(`namecard/${c.icon}`)}
                  alt=""
                  width={128}
                  height={84}
                  loading="lazy"
                  className="aspect-3/2 w-full object-cover"
                />
                <span className="mt-1 line-clamp-2 text-xs leading-tight">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
