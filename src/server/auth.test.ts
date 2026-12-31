import { DatabaseSync } from "node:sqlite";
import { handleOAuthUserInfo } from "better-auth/oauth2";
import { describe, expect, it, vi } from "vitest";
import { createAuth } from "./auth";

vi.mock("./mail", () => ({ sendMail: vi.fn().mockResolvedValue(undefined) }));

async function setup() {
  const db = new DatabaseSync(":memory:");
  process.env.GOOGLE_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
  const auth = await createAuth({ google: true, email: true }, db);
  const ctx = await auth.$context;
  const endpointContext = { context: ctx, headers: new Headers() } as unknown as Parameters<
    typeof handleOAuthUserInfo
  >[0];
  return { db, auth, endpointContext };
}

describe("social sign-in as source of truth", () => {
  it("logs in via Google over an unconfirmed password account and drops the unconfirmed password", async () => {
    const { db, auth, endpointContext } = await setup();
    const email = "traveler@example.com";

    await auth.api.signUpEmail({
      body: { email, password: "unconfirmed-password-123", name: "Traveler" },
    });

    const before = db.prepare("SELECT id, emailVerified FROM user WHERE email = ?").get(email) as {
      id: string;
      emailVerified: number;
    };
    expect(before.emailVerified).toBe(0);

    const linked = await handleOAuthUserInfo(endpointContext, {
      userInfo: { id: "google-sub-1", email, name: "Traveler", emailVerified: true },
      account: { providerId: "google", accountId: "google-sub-1" },
    });

    expect(linked.error).toBeNull();
    expect(linked.data?.session).toBeTruthy();
    expect(linked.data?.user.email).toBe(email);

    const after = db.prepare("SELECT emailVerified FROM user WHERE id = ?").get(before.id) as {
      emailVerified: number;
    };
    expect(after.emailVerified).toBe(1);

    const providers = (
      db.prepare("SELECT providerId FROM account WHERE userId = ?").all(before.id) as { providerId: string }[]
    ).map((r) => r.providerId);
    expect(providers).toEqual(["google"]);
  });

  it("keeps a confirmed password when linking Google", async () => {
    const { db, auth, endpointContext } = await setup();
    const email = "verified@example.com";

    await auth.api.signUpEmail({
      body: { email, password: "confirmed-password-123", name: "Traveler" },
    });
    db.prepare("UPDATE user SET emailVerified = 1 WHERE email = ?").run(email);

    const linked = await handleOAuthUserInfo(endpointContext, {
      userInfo: { id: "google-sub-2", email, name: "Traveler", emailVerified: true },
      account: { providerId: "google", accountId: "google-sub-2" },
    });

    expect(linked.error).toBeNull();
    expect(linked.data?.session).toBeTruthy();

    const providers = (
      db
        .prepare("SELECT providerId FROM account WHERE userId = ? ORDER BY providerId")
        .all(linked.data!.user.id) as { providerId: string }[]
    ).map((r) => r.providerId);
    expect(providers).toEqual(["credential", "google"]);
  });
});
