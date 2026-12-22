"use client";

import { useState } from "react";
import type { Wish } from "@/lib/types";
import { parseUigf } from "@/lib/uigf";
import { useTracker } from "./tracker";
import { ErrorNote, Field } from "./ui";

export function ImportFile({ onLoaded }: { onLoaded: (wishes: Wish[], skipped: number) => void }) {
  const { account, index } = useTracker();
  const [error, setError] = useState<string>();

  async function read(file: File | undefined) {
    if (!file) return;
    setError(undefined);
    try {
      const { wishes, skipped } = parseUigf(JSON.parse(await file.text()), account, index);
      onLoaded(wishes, skipped);
    } catch (e) {
      setError(e instanceof SyntaxError ? "That file isn't valid JSON." : (e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <Field
        label="UIGF file"
        id="uigf-file"
        hint={`UIGF is the JSON format most wish trackers can export. The file has to include UID ${account.uid}.`}
      >
        <input
          id="uigf-file"
          type="file"
          accept=".json,application/json"
          className="field py-2 file:mr-3 file:rounded-sm file:border-0 file:bg-raised file:px-3 file:py-1 file:font-medium"
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </Field>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
