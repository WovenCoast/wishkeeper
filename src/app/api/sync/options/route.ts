import { connection } from "next/server";
import { getSyncOptions } from "@/server/auth";

/** Tells the Sync page which ways to sign in it can offer. */
export async function GET() {
  // The settings come from the running server, not the build.
  await connection();
  return Response.json(getSyncOptions(), { headers: { "Cache-Control": "no-store" } });
}
