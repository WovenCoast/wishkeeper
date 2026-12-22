import { isBannerType } from "@/lib/pools";

const HOSTS = {
  global: { url: "https://public-operation-hk4e-sg.hoyoverse.com", biz: "hk4e_global" },
  cn: { url: "https://public-operation-hk4e.mihoyo.com", biz: "hk4e_cn" },
};

const ERRORS: Record<number, { status: number; error: string }> = {
  [-100]: { status: 400, error: "HoYoverse rejected this link. Open your wish history in the game and copy a new one." },
  [-101]: { status: 400, error: "This link has expired. Open your wish history in the game and copy a new one." },
  [-110]: { status: 429, error: "HoYoverse is limiting requests. Wait a minute and try again." },
};

const fail = (status: number, error: string) => Response.json({ error }, { status });

/**
 * HoYoverse's API doesn't allow calls from other websites, so this passes one page through.
 * The key arrives in the request body to keep it out of access logs, and nothing is stored.
 */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "Not allowed.");

  const body = await request.json().catch(() => null);
  if (
    typeof body?.authkey !== "string" ||
    body.authkey.length === 0 ||
    body.authkey.length > 4096 ||
    !isBannerType(body.type) ||
    !/^\d{1,20}$/.test(body.endId) ||
    !/^\d{1,3}$/.test(body.authkeyVer) ||
    !/^\d{1,3}$/.test(body.signType)
  ) {
    return fail(400, "The import request was malformed.");
  }

  const host = body.region === "cn" ? HOSTS.cn : HOSTS.global;
  const params = new URLSearchParams({
    authkey_ver: String(body.authkeyVer),
    sign_type: String(body.signType),
    auth_appid: "webview_gacha",
    lang: "en-us",
    game_biz: host.biz,
    authkey: body.authkey,
    gacha_type: body.type,
    page: "1",
    size: "20",
    end_id: String(body.endId),
  });

  try {
    const res = await fetch(`${host.url}/gacha_info/api/getGachaLog?${params}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = await res.json();
    if (json.retcode !== 0) {
      const known = ERRORS[json.retcode];
      return known ? fail(known.status, known.error) : fail(502, `HoYoverse returned error ${json.retcode}: ${json.message}`);
    }
    return Response.json({ list: json.data?.list ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(502, "Couldn't reach HoYoverse. Try again in a minute.");
  }
}
