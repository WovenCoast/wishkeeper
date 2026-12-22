import { connection } from "next/server";
import { getNameCards } from "@/lib/catalog-server";

/** Every namecard in the game, for picking a site background. */
export async function GET() {
  await connection();
  try {
    return Response.json(await getNameCards(), {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (error) {
    console.warn("Namecard list failed:", error);
    return Response.json({ error: "The namecards couldn't be loaded. Try again in a minute." }, { status: 502 });
  }
}
