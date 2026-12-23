# Wishkeeper

A Genshin Impact wish tracker. It shows the pity behind every 5★, how your 50/50s went, and what you spent on each banner. Wish history is stored in the visitor's browser (IndexedDB), and the site keeps working offline after the first visit.

## Run it

```
npm install
npm run dev        # http://localhost:3000
npm test
npm run build && npm start
```

It needs a host that runs Next.js route handlers, because a static export can't serve the API routes. There is no database and there are no environment variables.

### Docker

`compose.yaml` builds the app and joins it to an existing Docker network named `cloudflare`. No port is published on the host, so point the tunnel's public hostname at `http://wishkeeper:3000`.

```
docker compose up -d --build
```

## How wishes get in

- **Link.** HoYoverse only returns wish history to a private link the game creates, so a UID isn't enough. The player pastes that link and the browser pages through `/api/wishes`, which relays each request because HoYoverse blocks calls from other sites. The key is sent in the request body and never stored. `public/wish-link.ps1` is an optional script players can run to find their link on Windows.
- **File.** UIGF JSON, v2 to v4.
- **By hand.** Single items with an optional pity, a whole ten-pull, or a run of 3★s. The list mirrors the in-game history (five to a page), and 3★s are stored as blocks between the entries. Dragging an entry rewrites its time to one second from its new neighbour (`src/lib/reorder.ts`), because the order of pulls comes from their times.

## How it stays current

`/api/catalog` combines these sources, caches them for an hour, and falls back to the copy in `src/data/catalog-seed.json` if one is down. New characters and banners don't need a deploy.

| Data | Source |
| --- | --- |
| Characters, weapons, icons | [Project Amber](https://gi.yatta.moe) |
| Banner history | [Snap.Metadata](https://github.com/DGP-Studio/Snap.Metadata) |
| Profile picture names | [Snap.Metadata](https://github.com/DGP-Studio/Snap.Metadata), with the images from Enka.Network |
| Current banners, as a backup | [ennead.cc](https://api.ennead.cc) |
| Player profiles | [Enka.Network](https://enka.network), with namecards and artifact sets from Project Amber |

Akasha's rankings aren't fetched, because its bot protection blocks requests from servers. Players can open their own Akasha data and paste it into the Profile page instead (`src/lib/akasha.ts`).

Run `npm run seed` now and then to refresh the fallback copy.

## How results are worked out

- Both character banners share one pity counter. A 5★ is a loss if it wasn't featured on the banner running at that moment on the player's server. The next one is then guaranteed.
- Version launches happen worldwide at once, while other banner changes follow each server's clock. `src/lib/time.ts` handles both.
- If the history starts partway through, the first 5★ is shown as a minimum (`15+`) and left out of averages until the player sets a starting point in Settings.
- Chances and the luck score come from `src/lib/odds.ts`. HoYoverse only publishes the base rate, average and hard pity, so the climb during soft pity is the community's estimate. A test checks that it still averages out to the published rates.
- The weapon banner counts any featured 5★ as a win, since the history doesn't record the Epitomized Path choice.
