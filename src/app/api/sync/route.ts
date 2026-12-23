import { MAX_CHANGES, type SyncRequest } from "@/lib/sync-records";
import { getAuth } from "@/server/auth";
import { getSyncDatabase } from "@/server/database";
import { syncRecords } from "@/server/sync-store";

const MAX_BODY = 1_000_000;

const fail = (status: number, error: string) => Response.json({ error }, { status });

function isSyncRequest(body: unknown): body is SyncRequest {
  const { owner, cursor, changes } = (body ?? {}) as Partial<SyncRequest>;
  return (
    typeof owner === "string" &&
    Number.isInteger(cursor) &&
    cursor! >= 0 &&
    Array.isArray(changes) &&
    changes.length <= MAX_CHANGES &&
    changes.every(
      (c) =>
        (c?.kind === "account" || c?.kind === "wish") &&
        typeof c.key === "string" &&
        c.key.length <= 80 &&
        typeof c.data === "object" &&
        Number.isInteger(c.base),
    )
  );
}

/** Swaps changes between one device and the signed-in player's synced history. */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "Not allowed.");
  const auth = await getAuth();
  if (!auth) return fail(404, "Sync isn't set up on this site.");
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return fail(401, "You're signed out. Sign in again to keep syncing.");

  if (Number(request.headers.get("content-length")) > MAX_BODY) return fail(413, "That's too much to sync at once.");
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, "That's too much to sync at once.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "The sync request was malformed.");
  }
  if (!isSyncRequest(body)) return fail(400, "The sync request was malformed.");
  if (body.owner !== session.user.id) return fail(401, "Someone else is signed in now.");

  return Response.json(syncRecords(getSyncDatabase(), session.user.id, body), {
    headers: { "Cache-Control": "no-store" },
  });
}
