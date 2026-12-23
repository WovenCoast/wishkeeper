"use client";

import { useState } from "react";
import type { SyncOptions } from "@/server/auth";
import { authClient, useSync } from "./sync-provider";
import { ErrorNote, Field, Tabs } from "./ui";

const MIN_PASSWORD = 10;
const RETURN_TO = "/sync";

/** Turns a failed sign-in request into something the player can act on. */
export function authError(error: { code?: string; status?: number }): string {
  if (error.status === 429) return "Too many tries. Wait a few minutes and try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match. If you signed up with Google, use the Google button.";
    case "INVALID_EMAIL":
      return "Enter a full email address, like name@example.com.";
    case "PASSWORD_TOO_SHORT":
      return `Use at least ${MIN_PASSWORD} characters.`;
    case "PASSWORD_TOO_LONG":
      return "Use 128 characters or fewer.";
    case "INVALID_TOKEN":
      return "That link has expired or was already used. Ask for a new one.";
    default:
      return error.status ? "That didn't work. Try again in a minute." : "You seem to be offline. Try again later.";
  }
}

export function SignIn({ options }: { options: SyncOptions }) {
  const [error, setError] = useState<string>();
  const [leaving, setLeaving] = useState(false);

  async function withGoogle() {
    setLeaving(true);
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: RETURN_TO,
      errorCallbackURL: RETURN_TO,
    });
    if (!error) return;
    setError(authError(error));
    setLeaving(false);
  }

  return (
    <div className="panel space-y-5 p-5 sm:p-6">
      {options.google && (
        <button className="btn w-full gap-3" disabled={leaving} onClick={() => void withGoogle()}>
          <GoogleLogo />
          Continue with Google
        </button>
      )}
      <ErrorNote>{error}</ErrorNote>
      {options.google && options.email && (
        <p className="flex items-center gap-3 text-sm text-muted">
          <span className="h-px flex-1 bg-line" />
          or use your email
          <span className="h-px flex-1 bg-line" />
        </p>
      )}
      {options.email && <EmailForm />}
    </div>
  );
}

type Mode = "in" | "up" | "forgot";

function EmailForm() {
  const { checkSession } = useSync();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<"confirm" | "reset">();

  function changeMode(next: Mode) {
    setMode(next);
    setError(undefined);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    if (mode === "up" && password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    setBusy(true);
    const address = email.trim();
    if (mode === "forgot") {
      const { error } = await authClient.requestPasswordReset({ email: address, redirectTo: "/reset-password" });
      if (error) setError(authError(error));
      else setSent("reset");
    } else if (mode === "up") {
      const { error } = await authClient.signUp.email({
        email: address,
        password,
        // Required by the library but never shown.
        name: "Traveler",
        callbackURL: RETURN_TO,
      });
      if (error) setError(authError(error));
      else setSent("confirm");
    } else {
      const { error } = await authClient.signIn.email({ email: address, password, callbackURL: RETURN_TO });
      if (error?.code === "EMAIL_NOT_VERIFIED") setSent("confirm");
      else if (error) setError(authError(error));
      else await checkSession();
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <div className="enter space-y-4">
        <div role="status">
          <h2 className="text-xl font-bold">Check your email</h2>
          <p className="mt-1 text-muted">
            {sent === "confirm"
              ? `We sent a link to ${email.trim()}. Open it to confirm the address and start syncing. If you already have an account, sign in instead.`
              : `If ${email.trim()} has an account here, a link to choose a new password is on its way.`}
          </p>
        </div>
        <button
          className="btn"
          onClick={() => {
            setSent(undefined);
            changeMode("in");
          }}
        >
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {mode === "forgot" ? (
        <div>
          <h2 className="text-xl font-bold">Forgot your password?</h2>
          <p className="mt-1 text-muted">Enter your email and we&apos;ll send you a link to choose a new one.</p>
        </div>
      ) : (
        <Tabs
          label="Sign in or create an account"
          options={[
            { id: "in", name: "Sign in" },
            { id: "up", name: "Create account" },
          ]}
          value={mode}
          onChange={changeMode}
        />
      )}
      <Field label="Email" id="sync-email">
        <input
          id="sync-email"
          type="email"
          autoComplete="email"
          className="field"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {mode !== "forgot" && (
        <Field
          label="Password"
          id="sync-password"
          hint={
            mode === "up" && `At least ${MIN_PASSWORD} characters. Don't reuse the one from your HoYoverse account.`
          }
        >
          <input
            id="sync-password"
            type="password"
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            className="field"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
      )}
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="btn btn-primary" disabled={busy || !email.trim() || (mode !== "forgot" && !password)}>
          {mode === "in" ? "Sign in" : mode === "up" ? "Create account" : "Send link"}
        </button>
        {mode === "in" && (
          <button type="button" className="underline" onClick={() => changeMode("forgot")}>
            Forgot your password?
          </button>
        )}
        {mode === "forgot" && (
          <button type="button" className="underline" onClick={() => changeMode("in")}>
            Back to sign in
          </button>
        )}
      </div>
    </form>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path
        fill="#4285F4"
        d="M45.100 24.500c0-1.600-.1-3.100-.4-4.500H24v8.500h11.800c-.5 2.800-2.100 5.100-4.400 6.700v5.500h7.100c4.200-3.800 6.600-9.500 6.600-16.200Z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.900 0 10.900-2 14.500-5.300l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.900-12.300-9H4.400v5.700C8 41.100 15.400 46 24 46Z"
      />
      <path
        fill="#FBBC05"
        d="M11.700 28.300a13.200 13.200 0 0 1 0-8.500v-5.700H4.400a22 22 0 0 0 0 19.900l7.300-5.700Z"
      />
      <path
        fill="#EA4335"
        d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300C34.900 4.200 29.900 2 24 2 15.400 2 8 6.900 4.400 14.100l7.300 5.700c1.800-5.200 6.600-9 12.300-9Z"
      />
    </svg>
  );
}
