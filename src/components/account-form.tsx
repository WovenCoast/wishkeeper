"use client";

import { useState } from "react";
import { addAccount } from "@/lib/db";
import { serverFromUid, SERVERS } from "@/lib/servers";
import type { ServerId } from "@/lib/types";
import { useTrackerState } from "./tracker";
import { ErrorNote, Field } from "./ui";

export function AccountForm({ onAdded }: { onAdded?: () => void }) {
  const { accounts } = useTrackerState();
  const [server, setServer] = useState<ServerId>("os_usa");
  const [uid, setUid] = useState("");
  const [nickname, setNickname] = useState("");
  const [status, setStatus] = useState<{ busy?: boolean; found?: string; error?: string }>({});

  function changeUid(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 10);
    setUid(digits);
    setStatus({});
    const detected = serverFromUid(digits);
    if (detected) setServer(detected.id);
  }

  async function lookUp() {
    setStatus({ busy: true });
    try {
      const res = await fetch(`/api/profile?uid=${uid}`);
      const body = await res.json();
      if (!res.ok) return setStatus({ error: body.error });
      setNickname(body.nickname);
      setStatus({ found: body.level ? `Found ${body.nickname}, Adventure Rank ${body.level}.` : `Found ${body.nickname}.` });
    } catch {
      setStatus({ error: "Couldn't look up that UID. You can still add the account." });
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const detected = serverFromUid(uid);
    if (!detected) return setStatus({ error: "Enter the 9 or 10 digit UID from the bottom right of the game screen." });
    if (detected.id !== server) return setStatus({ error: `UID ${uid} is on the ${detected.name} server.` });
    if (accounts.some((a) => a.uid === uid)) return setStatus({ error: "That account is already added." });
    await addAccount({ uid, server, nickname: nickname.trim(), createdAt: Date.now() });
    setUid("");
    setNickname("");
    setStatus({});
    onAdded?.();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="UID" id="uid">
          <input
            id="uid"
            className="field tabular-nums"
            inputMode="numeric"
            autoComplete="off"
            placeholder="600000000"
            value={uid}
            onChange={(e) => changeUid(e.target.value)}
          />
        </Field>
        <Field label="Server" id="server">
          <select id="server" className="field" value={server} onChange={(e) => setServer(e.target.value as ServerId)}>
            {SERVERS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Nickname (optional)" id="nickname">
        <div className="flex gap-2">
          <input
            id="nickname"
            className="field"
            autoComplete="off"
            maxLength={40}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
          <button
            type="button"
            className="btn whitespace-nowrap"
            disabled={!serverFromUid(uid) || status.busy}
            onClick={() => void lookUp()}
          >
            {status.busy ? "Looking up" : "Find by UID"}
          </button>
        </div>
      </Field>
      {status.found && <p role="status">{status.found}</p>}
      <ErrorNote>{status.error}</ErrorNote>
      <button className="btn btn-primary">Add account</button>
    </form>
  );
}
