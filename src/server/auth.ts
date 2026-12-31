import type { DatabaseSync } from "node:sqlite";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { getAuthDatabase, getSyncDatabase } from "./database";
import { sendMail } from "./mail";
import { deleteSyncRecords } from "./sync-store";

const DAY = 60 * 60 * 24;

export interface SyncOptions {
  google: boolean;
  email: boolean;
}

/** Which ways to sign in are set up, or null when this site doesn't offer sync. */
export function getSyncOptions(): SyncOptions | null {
  const env = process.env;
  const development = env.NODE_ENV !== "production";
  if (!development && (!env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL)) return null;
  const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const email = development || Boolean(env.SMTP_URL && env.EMAIL_FROM);
  return google || email ? { google, email } : null;
}

function createOptions({ google, email }: SyncOptions, database: DatabaseSync) {
  return {
    appName: "Wishkeeper",
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
    // Only reached in development, since production requires a real one.
    secret: process.env.BETTER_AUTH_SECRET || "wishkeeper-development-only-secret",
    database,
    session: { expiresIn: 60 * DAY, updateAge: DAY },
    emailAndPassword: {
      enabled: email,
      requireEmailVerification: true,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) =>
        sendMail({
          to: user.email,
          subject: "Reset your Wishkeeper password",
          intro: "Someone asked to reset the password for this email address. The link works for one hour.",
          button: "Choose a new password",
          url,
          ignore: "If that wasn't you, ignore this email. Your password stays the same.",
        }),
    },
    emailVerification: {
      autoSignInAfterVerification: true,
      sendOnSignIn: true,
      sendVerificationEmail: async ({ user, url }) =>
        sendMail({
          to: user.email,
          subject: "Confirm your email for Wishkeeper",
          intro: "Confirm this email address to start syncing your wish history. The link works for one hour.",
          button: "Confirm my email",
          url,
          ignore: "If you didn't create a Wishkeeper account, ignore this email and don't open the link.",
        }),
    },
    socialProviders: google
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! } }
      : {},
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
        // Social providers are the source of truth; the hook below drops any unconfirmed password first.
        requireLocalEmailVerified: false,
      },
    },
    databaseHooks: {
      account: {
        create: {
          before: async (account) => {
            if (account.providerId === "credential") return;
            const existing = database.prepare("SELECT emailVerified FROM user WHERE id = ?").get(account.userId) as
              | { emailVerified: number }
              | undefined;
            if (existing && !existing.emailVerified) {
              database.prepare("DELETE FROM account WHERE userId = ? AND providerId = 'credential'").run(account.userId);
            }
          },
        },
      },
    },
    user: {
      deleteUser: {
        enabled: true,
        // Goes first, so a failure can never leave a history behind without its owner.
        beforeDelete: async (user) => deleteSyncRecords(getSyncDatabase(), user.id),
      },
    },
    rateLimit: {
      // Each of these sends an email, so they get stricter limits than the built-in ones.
      customRules: {
        "/sign-up/email": { window: 600, max: 5 },
        "/send-verification-email": { window: 600, max: 3 },
        "/request-password-reset": { window: 600, max: 3 },
      },
    },
    // Cloudflare sets this header itself and drops any value a visitor sends.
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    telemetry: { enabled: false },
  } satisfies BetterAuthOptions;
}

export async function createAuth(syncOptions: SyncOptions, database: DatabaseSync = getAuthDatabase()) {
  const options = createOptions(syncOptions, database);
  const { runMigrations } = await getMigrations(options);
  await runMigrations();
  return betterAuth(options);
}

let auth: ReturnType<typeof createAuth> | undefined;

/** The sign-in service, with its tables ready. Null when sync isn't set up. */
export async function getAuth() {
  const options = getSyncOptions();
  if (!options) return null;
  auth ??= createAuth(options);
  try {
    return await auth;
  } catch (error) {
    // Try again on the next request instead of failing until a restart.
    auth = undefined;
    throw error;
  }
}
