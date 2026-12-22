"use client";

import { useEffect, useRef, useState } from "react";
import { importFromLink, type ImportProgress } from "@/lib/import-link";
import { getPool } from "@/lib/pools";
import type { Wish } from "@/lib/types";
import { parseWishLink } from "@/lib/wish-link";
import { useTracker } from "./tracker";
import { ErrorNote, Field } from "./ui";

export function ImportLink({ onLoaded }: { onLoaded: (wishes: Wish[]) => void }) {
  const { account, wishes, index } = useTracker();
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState<ImportProgress>();
  const [copied, setCopied] = useState(false);
  const controller = useRef<AbortController>(null);
  const command = `irm ${window.location.origin}/wish-link.ps1 | iex`;

  useEffect(() => () => controller.current?.abort(), []);

  async function start(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const link = parseWishLink(text);
      onLoaded(await importFromLink(link, account.uid, index, wishes, setProgress, abort.signal));
    } catch (e) {
      if (!abort.signal.aborted) setError((e as Error).message);
    } finally {
      setProgress(undefined);
    }
  }

  if (account.sample) {
    return <p>The sample account can&apos;t import wishes. Add your own account in Settings first.</p>;
  }

  return (
    <div className="space-y-8">
      <p className="max-w-prose">
        A UID alone can&apos;t open your wish history. The game creates a private link each time you look at it, and
        that link works for about 24 hours.
      </p>
      <section>
        <h2 className="mb-3 text-xl font-bold">Get your link on a Windows PC</h2>
        <ol className="list-decimal space-y-3 pl-5">
          <li>In the game, open Wish, then History, and wait for the list to load.</li>
          <li>
            Open Windows PowerShell and paste this command:
            <div className="mt-2 flex flex-wrap gap-2">
              <code className="field flex min-w-0 flex-1 items-center overflow-x-auto font-mono text-sm whitespace-nowrap">
                {command}
              </code>
              <button
                className="btn"
                onClick={() =>
                  void navigator.clipboard.writeText(command).then(
                    () => setCopied(true),
                    () => setError("Copying was blocked. Select the command and copy it yourself."),
                  )
                }
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">
              It finds the link in the game&apos;s browser cache and copies it.{" "}
              <a className="underline" href="/wish-link.ps1" target="_blank">
                Read the script
              </a>{" "}
              before you run it.
            </p>
          </li>
          <li>Paste the link below.</li>
        </ol>
        <p className="mt-4 text-sm text-muted">
          Playing on a phone or console? Sign in to the same account on a PC, import a file from another tracker, or
          type your pulls in.
        </p>
      </section>
      <form onSubmit={start} className="space-y-4">
        <Field
          label="Wish history link"
          id="wish-link"
          hint="Treat this link like a temporary password. It passes through our server to reach HoYoverse and is never saved."
        >
          <textarea
            id="wish-link"
            className="field font-mono text-sm break-all"
            rows={4}
            spellCheck={false}
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <ErrorNote>{error}</ErrorNote>
        {progress ? (
          <div className="flex items-center gap-4">
            <button type="button" className="btn" onClick={() => controller.current?.abort()}>
              Cancel
            </button>
            <p role="status">
              Reading {getPool(progress.pool).name.toLowerCase()} wishes. {progress.count.toLocaleString("en")} so far.
            </p>
          </div>
        ) : (
          <button className="btn btn-primary" disabled={!text.trim()}>
            Import wishes
          </button>
        )}
      </form>
    </div>
  );
}
