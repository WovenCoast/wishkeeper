export interface WishLink {
  authkey: string;
  authkeyVer: string;
  signType: string;
  region: "global" | "cn";
}

/** Pulls the access key out of a pasted wish history link. */
export function parseWishLink(text: string): WishLink {
  const match = text.trim().match(/https?:\/\/\S+/);
  if (!match) throw new Error("Paste the full link. It starts with https://");

  let url: URL;
  try {
    url = new URL(match[0]);
  } catch {
    throw new Error("That link is not a valid web address.");
  }

  // Some links carry their parameters after the # instead of before it.
  const params = url.searchParams.has("authkey")
    ? url.searchParams
    : new URLSearchParams(url.hash.split("?")[1] ?? "");
  const authkey = params.get("authkey")?.replaceAll(" ", "+");
  if (!authkey) throw new Error("That link has no access key in it. Copy it again from the wish history page.");

  const game = params.get("game_biz") ?? "";
  if (game && !game.startsWith("hk4e")) throw new Error("That link is from a different HoYoverse game.");

  return {
    authkey,
    authkeyVer: params.get("authkey_ver") ?? "1",
    signType: params.get("sign_type") ?? "2",
    region: game === "hk4e_cn" || url.hostname.endsWith("mihoyo.com") ? "cn" : "global",
  };
}
