"use client";

import { useMemo } from "react";
import { findCharacter } from "@/lib/catalog";
import { bestBuild, type PlayerBuild, type PlayerProfile } from "@/lib/player";
import { getServer } from "@/lib/servers";
import { summariseItems } from "@/lib/stats";
import { ArtifactCard } from "./artifact-card";
import { BuildShowcase } from "./build-showcase";
import { Rankings } from "./rankings";
import { useNow, useTracker } from "./tracker";
import { ErrorNote, PageTitle, Stat } from "./ui";

const number = (value: number) => Math.round(value).toLocaleString("en");

export function Profile() {
  const { account } = useTracker();
  if (account.sample) {
    return (
      <>
        <PageTitle>Profile</PageTitle>
        <p>The sample account isn&apos;t a real player. Add your own account in Settings to see a profile.</p>
      </>
    );
  }
  return <LoadedProfile uid={account.uid} />;
}

function LoadedProfile({ uid }: { uid: string }) {
  const { account, stats, players } = useTracker();
  const now = useNow();
  const cached = players.profiles.get(uid);

  const collection = useMemo(() => new Map(summariseItems(stats).map((s) => [s.name, s])), [stats]);
  const profile = cached?.profile;

  return (
    <>
      <PageTitle
        aside={
          <div className="flex items-center gap-3">
            {cached && <span className="text-sm text-muted">Updated {timeAgo(now - cached.fetchedAt)}</span>}
            <button className="btn" disabled={players.busy} onClick={() => void players.refresh()}>
              {players.busy ? "Updating" : "Update"}
            </button>
          </div>
        }
      >
        {profile?.nickname || account.nickname || "Profile"}
      </PageTitle>
      <ErrorNote>{players.error}</ErrorNote>
      {!profile ? (
        !players.error && (
          <p role="status" className="text-muted">
            Loading the public profile for UID {uid}
          </p>
        )
      ) : (
        <div className="space-y-12">
          <Summary profile={profile} server={getServer(account.server).name} />
          <section>
            <h2 className="mb-1 text-xl font-bold">Builds</h2>
            <p className="mb-4 max-w-prose text-sm text-muted">
              Pick a character to see their build. The game only shares characters in your showcase. Swap them in the game and update here, and earlier builds
              stay saved.
            </p>
            {profile.builds.length === 0 ? (
              <p className="max-w-prose">
                No characters are visible. In the game, open your profile, add characters to the showcase and turn on
                Show Character Details.
              </p>
            ) : (
              <BuildShowcase
                key={uid}
                profile={profile}
                rankedFirst={bestBuild(profile.builds, cached.rankings?.list)?.characterId}
                collection={collection}
              />
            )}
          </section>
          <BestArtifacts builds={profile.builds} />
          <Rankings uid={uid} saved={cached.rankings} />
        </div>
      )}
    </>
  );
}

function timeAgo(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 120) return `${minutes} min ago`;
  return minutes < 2880 ? `${Math.floor(minutes / 60)} hours ago` : `${Math.floor(minutes / 1440)} days ago`;
}

const STYGIAN = ["", "Normal", "Advancing", "Hard", "Menacing", "Fearless", "Dire"];

function Summary({ profile, server }: { profile: PlayerProfile; server: string }) {
  const { abyss, theater, stygian } = profile;
  return (
    <section>
      {profile.signature && <p className="mb-6 max-w-prose text-lg text-muted">{profile.signature}</p>}
      <dl className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        <Stat label="UID" value={profile.uid} note={server} />
        {profile.level !== undefined && (
          <Stat
            label="Adventure Rank"
            value={profile.level}
            note={profile.worldLevel !== undefined && `World Level ${profile.worldLevel}`}
          />
        )}
        {profile.achievements !== undefined && <Stat label="Achievements" value={number(profile.achievements)} />}
        {profile.maxFriendships !== undefined && <Stat label="Max friendship" value={`${profile.maxFriendships} characters`} />}
        {abyss && (
          <Stat
            label="Spiral Abyss"
            value={`${abyss.floor}-${abyss.chamber}`}
            note={abyss.stars !== undefined && `${abyss.stars} stars`}
          />
        )}
        {theater && (
          <Stat
            label="Imaginarium Theater"
            value={`Act ${theater.act}`}
            note={theater.stars !== undefined && `${theater.stars} stars`}
          />
        )}
        {stygian && (
          <Stat
            label="Stygian Onslaught"
            value={STYGIAN[stygian.difficulty] ?? `Level ${stygian.difficulty}`}
            note={stygian.seconds !== undefined && `Cleared in ${stygian.seconds} s`}
          />
        )}
      </dl>
    </section>
  );
}

function BestArtifacts({ builds }: { builds: PlayerBuild[] }) {
  const { index } = useTracker();
  const best = builds
    .flatMap((b) => b.artifacts.map((artifact) => ({ artifact, item: findCharacter(index, b.characterId) })))
    .filter((a) => a.artifact.critValue > 0)
    .sort((a, b) => b.artifact.critValue - a.artifact.critValue)
    .slice(0, 5);
  if (best.length === 0) return null;

  return (
    <section>
      <h2 className="mb-1 text-xl font-bold">Your best artifacts</h2>
      <p className="mb-4 text-sm text-muted">By crit value: CRIT Rate substat doubled, plus CRIT DMG substat.</p>
      <ul className="artifact-row reveal">
        {best.map(({ artifact, item }) => (
          <ArtifactCard key={item.id + artifact.slot} artifact={artifact} owner={{ name: item.name, item }} />
        ))}
      </ul>
    </section>
  );
}
