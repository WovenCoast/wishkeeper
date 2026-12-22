import { connection } from "next/server";
import { getCatalog } from "@/lib/catalog-server";

export async function GET() {
  await connection();
  const { catalog, complete } = await getCatalog();
  return Response.json(catalog, {
    headers: {
      "Cache-Control": complete ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" : "no-store",
    },
  });
}
