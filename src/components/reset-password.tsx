"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { authError } from "./sign-in";
import { authClient } from "./sync-provider";
import { ErrorNote, Field, PageTitle } from "./ui";

/** Where the link in a password reset email leads. */
export function ResetPassword() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
    if (error) setError(authError(error));
    else setDone(true);
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle>New password</PageTitle>
      {done ? (
        <div className="enter space-y-4" role="status">
          <p>Your password is changed, and every device has been signed out. Sign in with the new one.</p>
          <Link href="/sync" className="btn btn-primary">
            Sign in
          </Link>
        </div>
      ) : token ? (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="New password" id="new-password" hint="At least 10 characters.">
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              className="field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn btn-primary" disabled={busy || !password}>
            Change password
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <p>This link has expired or was already used. You can ask for a new one from the sign-in form.</p>
          <Link href="/sync" className="btn">
            Go to sign in
          </Link>
        </div>
      )}
    </div>
  );
}
