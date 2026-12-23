"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { findCharacter } from "@/lib/catalog";
import { setActiveAccount } from "@/lib/db";
import { bestBuild, totalCritValue } from "@/lib/player";
import { getServer } from "@/lib/servers";
import type { Account, Item } from "@/lib/types";
import { Presence } from "./motion";
import { useSync } from "./sync-provider";
import { useTrackerState } from "./tracker";
import { iconUrl, Star } from "./ui";

export function nameCardUrl(card: string): string {
  return iconUrl(`namecard/${card}`);
}

/** The character that stands in for an account without a profile picture: its best build, or the last 5★ character it pulled. */
function useFace(account: Account): { item?: Item; caption?: string } {
  const { players, index, stats, account: active } = useTrackerState();
  const saved = players.profiles.get(account.uid);
  const build = saved && bestBuild(saved.profile.builds, saved.rankings?.list);
  const item = build && index && findCharacter(index, build.characterId);
  if (item)
    return { item, caption: `Best build: ${item.name}, ${totalCritValue(build.artifacts).toFixed(1)} crit value` };

  if (account.uid !== active?.uid || !stats) return {};
  const latest = [...stats.character.fives, ...stats.standard.fives]
    .filter((p) => p.item?.kind === "character")
    .reduce<{ time: string; item?: Item }>((a, p) => (p.wish.time > a.time ? { time: p.wish.time, item: p.item } : a), {
      time: "",
    }).item;
  return latest ? { item: latest, caption: `Latest 5★ character: ${latest.name}` } : {};
}

function Avatar({ account, size }: { account: Account; size: number }) {
  const { players } = useTrackerState();
  const { item } = useFace(account);
  const [failed, setFailed] = useState<string>();
  const picture = players.profiles.get(account.uid)?.profile.picture;
  const own = picture !== failed ? picture : undefined;
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-mark ${
        !own && item?.rarity === 4 ? "bg-four" : "bg-five"
      }`}
      style={{ width: size, height: size }}
    >
      {own ? (
        // eslint-disable-next-line @next/next/no-img-element -- small remote icon, already sized
        <img
          key={own}
          src={`https://enka.network/ui/${own}.png`}
          alt=""
          width={size}
          height={size}
          onError={() => setFailed(own)}
        />
      ) : item ? (
        // eslint-disable-next-line @next/next/no-img-element -- small remote icon, already sized
        <img key={item.icon} src={iconUrl(item.icon)} alt="" width={size} height={size} />
      ) : (
        <Star className="size-1/2 text-white" />
      )}
    </span>
  );
}

/** Shows who's playing in the header, and opens into a player card with the account list. */
export function PlayerPlate({ account }: { account: Account }) {
  const { accounts, players } = useTrackerState();
  const { options, status } = useSync();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const profile = players.profiles.get(account.uid)?.profile;
  const card = profile?.nameCard;

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="@container relative w-full min-w-0 md:w-72">
      <button
        ref={trigger}
        className="plate flex h-13 w-full items-center gap-2.5 rounded-full pr-4 pl-1.5 text-left"
        style={card ? { backgroundImage: `var(--plate-shade), url("${nameCardUrl(card)}")` } : undefined}
        aria-expanded={open}
        aria-controls="player-card"
        onClick={() => setOpen(!open)}
      >
        <Avatar account={account} size={42} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="-my-1 block truncate py-1 leading-snug font-semibold">
            {nameOf(account, profile?.nickname)}
          </span>
          <span className="block truncate text-sm opacity-85">
            {profile?.level ? `AR ${profile.level}` : getServer(account.server).name}
            {profile?.level && profile.worldLevel !== undefined && `, WL ${profile.worldLevel}`}
          </span>
        </span>
        {/* Dropped on the narrowest phones, where the name needs the room. */}
        <span className="grid gap-0.5 @max-[11rem]:hidden">
          {profile?.achievements !== undefined && (
            <PlateStat icon="UI_AchievementIcon_O001" label="Achievements" value={profile.achievements} />
          )}
          {profile?.abyss && (
            <PlateStat
              icon="UI_AchievementIcon_B005"
              label="Spiral Abyss"
              value={`${profile.abyss.floor}-${profile.abyss.chamber}`}
            />
          )}
        </span>
        <svg
          viewBox="0 0 12 8"
          className={`w-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <path d="m1 1.500 5 5 5-5" />
        </svg>
      </button>
      <Presence
        open={open}
        id="player-card"
        className="absolute origin-top-right top-full right-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] max-h-[calc(100dvh-6rem)] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-surface shadow-xl max-md:w-full"
      >
        <PlayerCard account={account} onLeave={() => setOpen(false)} />
        {accounts.length > 1 && (
          <ul aria-label="Switch account" className="border-t border-line p-2">
            {accounts
              .filter((a) => a.uid !== account.uid)
              .map((a) => {
                const other = players.profiles.get(a.uid)?.profile;
                return (
                  <li key={a.uid}>
                    <button
                      className="flex w-full items-center gap-3 rounded p-2 text-left hover:bg-raised"
                      onClick={() => {
                        setOpen(false);
                        void setActiveAccount(a.uid);
                      }}
                    >
                      <Avatar account={a} size={36} />
                      <span className="min-w-0 leading-tight">
                        <span className="-my-1 block truncate py-1 leading-snug font-semibold">
                          {nameOf(a, other?.nickname)}
                        </span>
                        <span className="block text-sm text-muted">
                          {other?.level ? `AR ${other.level}, ` : ""}
                          {getServer(a.server).name}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
          <Link href="/profile" className="btn" onClick={() => setOpen(false)}>
            Profile
          </Link>
          <Link href="/settings" className="btn" onClick={() => setOpen(false)}>
            Settings
          </Link>
          {options && (
            <Link href="/sync" className="btn" onClick={() => setOpen(false)}>
              {status === "expired" || status === "choose" || status === "error" ? "Sync needs you" : "Sync"}
            </Link>
          )}
          <Link
            href="/settings#add-account"
            className={`btn ${options ? "" : "col-span-2"}`}
            onClick={() => setOpen(false)}
          >
            Add account
          </Link>
        </div>
      </Presence>
    </div>
  );
}

/** A number beside the icon the game uses for it. The name shows on hover and to screen readers. */
function PlateStat({ icon, label, value }: { icon: string; label: string; value: string | number }) {
  return (
    <span
      className="flex items-center justify-end gap-1.5 text-sm leading-none font-semibold tabular-nums"
      title={label}
    >
      <span className="sr-only">{label}</span>
      {value}
      {/* eslint-disable-next-line @next/next/no-img-element -- small remote icon, already sized */}
      <img src={iconUrl(`achievement/${icon}`)} alt="" width={21} height={21} className="plate-icon" />
    </span>
  );
}

function nameOf(account: Account, inGame?: string): string {
  return account.nickname || inGame || account.uid;
}

function PlayerCard({ account, onLeave }: { account: Account; onLeave: () => void }) {
  const { players } = useTrackerState();
  const { caption } = useFace(account);
  const profile = players.profiles.get(account.uid)?.profile;
  const card = profile?.nameCard;
  const facts: [string, React.ReactNode][] = [];
  if (profile?.level) facts.push(["Adventure Rank", profile.level]);
  if (profile?.worldLevel !== undefined) facts.push(["World Level", profile.worldLevel]);
  if (profile?.achievements) facts.push(["Achievements", profile.achievements.toLocaleString("en")]);
  if (profile?.abyss) facts.push(["Spiral Abyss", `${profile.abyss.floor}-${profile.abyss.chamber}`]);
  if (profile?.theater) facts.push(["Theater", `Act ${profile.theater.act}`]);
  if (profile?.maxFriendships) facts.push(["Max friendship", profile.maxFriendships]);

  return (
    <div>
      <div
        className="plate flex items-end gap-3 p-4 pt-16"
        style={card ? { backgroundImage: `var(--card-shade), url("${nameCardUrl(card)}")` } : undefined}
      >
        <Avatar account={account} size={64} />
        <div className="min-w-0 pb-0.5 leading-tight">
          <p className="-my-1 truncate py-1 font-display text-xl leading-snug font-bold">
            {nameOf(account, profile?.nickname)}
          </p>
          <p className="text-sm">
            UID {account.uid}, {getServer(account.server).name}
          </p>
        </div>
      </div>
      <div className="space-y-3 p-4">
        {profile?.signature && <p>{profile.signature}</p>}
        {facts.length > 0 && (
          <dl className="grid grid-cols-3 gap-x-3 gap-y-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-lg leading-tight font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {caption && <p className="text-sm text-muted">{caption}</p>}
        {account.sample && <p className="text-sm text-muted">This account is made up, so it has no in-game profile.</p>}
        {players.busy && !profile && (
          <p role="status" className="text-sm text-muted">
            Loading your in-game profile
          </p>
        )}
        {players.error && !profile && (
          <p className="text-sm">
            {players.error}{" "}
            <Link href="/profile" className="underline" onClick={onLeave}>
              Details
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
