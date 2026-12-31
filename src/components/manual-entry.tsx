"use client";

import { useState } from "react";
import { bannerKey, bannersAt, bannerTitle } from "@/lib/catalog";
import { db, newManualId } from "@/lib/db";
import { BANNER_NAMES, getPool, poolOf } from "@/lib/pools";
import { addDuds, timeInMinute, undatedTime } from "@/lib/reorder";
import { VERSION_5_0_MS } from "@/lib/stats";
import { formatDate, momentToMs, msToWall, wallToMs } from "@/lib/time";
import type { Banner, BannerType, FiveStarResult, Item, Rarity, Wish } from "@/lib/types";
import { ItemSelect } from "./item-select";
import { ManualList } from "./manual-list";
import { useNow, useTracker } from "./tracker";
import { TenPull } from "./ten-pull";
import { ErrorNote, Field, Portrait, Star, Tabs } from "./ui";
import { useRememberedTab } from "./use-remembered-tab";

const MODES = [
  { id: "item", name: "A 4★ or 5★" },
  { id: "untracked", name: "Just 3★s" },
] as const;

const BANNER_ORDER: BannerType[] = ["301", "400", "302", "200", "500", "100"];

/** The format date and time inputs use, "YYYY-MM-DDTHH:mm". */
const toInput = (ms: number, tz: number) => msToWall(ms, tz).slice(0, 16).replace(" ", "T");

export function ManualEntry() {
  const { account, index, tz, wishes } = useTracker();
  const now = useNow();
  const [mode, setMode] = useRememberedTab("manual-entry", MODES);
  const [type, setType] = useState<BannerType>("301");
  const [bannerId, setBannerId] = useState("");
  const [time, setTime] = useState(() => toInput(Date.now(), tz));
  const [timeEdited, setTimeEdited] = useState(false);
  const [itemId, setItemId] = useState("");
  const [pity, setPity] = useState("");
  const [result, setResult] = useState<FiveStarResult | "auto">("auto");
  const [count, setCount] = useState("10");
  const [error, setError] = useState<string>();
  const [added, setAdded] = useState<string>();
  const [pulling, setPulling] = useState(false);

  const pool = getPool(poolOf(type));
  const item = index.byId.get(itemId);
  const maxPity = item?.rarity === 4 ? 10 : pool.hardPity;
  const choices = index.catalog.items.filter((i) => i.rarity >= 4);

  const banners = index.catalog.banners
    .filter((b) => b.type === type && momentToMs(b.start, tz) <= now)
    .sort((a, b) => momentToMs(b.start, tz) - momentToMs(a.start, tz));
  const range = (b: Banner) => ({
    from: toInput(momentToMs(b.start, tz), tz),
    to: toInput(Math.min(momentToMs(b.end, tz), now), tz),
  });
  const banner = banners.find((b) => bannerKey(b) === bannerId);
  const dateOptional = Boolean(banner) || type === "100";
  const limits = banner ? range(banner) : { from: "2020-09-28T00:00", to: toInput(now, tz) };
  const featured = (banner ? [banner] : time ? bannersAt(banners, wallToMs(time, tz), tz) : [])
    .flatMap((b) => [...b.five, ...b.four])
    .flatMap((id) => index.byId.get(id) ?? []);
  const targetMs = time ? wallToMs(time, tz) : banner ? momentToMs(banner.start, tz) : now;
  const canRadiance = pool.id === "character" && targetMs >= VERSION_5_0_MS;

  function changeType(next: BannerType) {
    setType(next);
    setBannerId("");
    if (next === "100") {
      if (!timeEdited) setTime("");
    } else if (!time) {
      setTime(toInput(now, tz));
      setTimeEdited(false);
    }
  }

  function changeBanner(id: string) {
    setBannerId(id);
    const chosen = banners.find((b) => bannerKey(b) === id);
    if (!chosen) {
      if (!time) {
        setTime(toInput(now, tz));
        setTimeEdited(false);
      }
      return;
    }
    const { from, to } = range(chosen);
    if (!timeEdited || (time && (time < from || time > to))) {
      setTime("");
      setTimeEdited(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    setAdded(undefined);

    if (mode === "untracked") {
      const pulls = Number(count);
      if (!Number.isInteger(pulls) || pulls < 1 || pulls > 1000) return setError("Enter how many 3★s, from 1 to 1000.");
      const history = wishes.filter((w) => poolOf(w.type) === pool.id);
      const blank = (): Wish => ({
        uid: account.uid,
        id: newManualId(),
        type,
        itemId: "",
        name: "",
        kind: "weapon",
        rarity: 3,
        time: "",
        source: "manual",
      });
      await db.wishes.put(addDuds(history, pulls, msToWall(now, tz), blank));
      return setAdded(`Added ${pulls} × 3★ to the top of the list.`);
    }

    let wishTime: string;
    let undated: true | undefined;
    if (time) {
      if (wallToMs(time, tz) > now) return setError("That time hasn't happened yet on your server.");
      if (banner && (time < limits.from || time > limits.to)) {
        return setError("That's outside the dates this banner ran. Change the time, or choose no specific banner.");
      }
      wishTime = timeInMinute(
        time.replace("T", " "),
        wishes.filter((w) => w.source === "manual"),
      );
    } else {
      if (!dateOptional) return setError("Choose a date and time.");
      const poolManual = wishes.filter((w) => w.source === "manual" && poolOf(w.type) === pool.id);
      if (banner) {
        const startMs = momentToMs(banner.start, tz);
        const endMs = Math.min(momentToMs(banner.end, tz), now);
        const anchorMs = Math.min(startMs + 3_600_000, endMs);
        wishTime = undatedTime(msToWall(anchorMs, tz), msToWall(startMs, tz), msToWall(endMs, tz), poolManual);
      } else {
        wishTime = undatedTime("2020-09-28 01:00:00", "2020-09-28 00:00:00", msToWall(now, tz), poolManual);
      }
      undated = true;
    }

    const base = {
      uid: account.uid,
      id: newManualId(),
      type,
      time: wishTime,
      source: "manual" as const,
      ...(undated && { undated }),
    };

    if (!item) return setError("Choose a character or weapon.");
    const at = pity === "" ? undefined : Number(pity);
    if (at !== undefined && (!Number.isInteger(at) || at < 1 || at > maxPity)) {
      return setError(`Pity for a ${item.rarity}★ here goes from 1 to ${maxPity}.`);
    }
    await db.wishes.add({
      ...base,
      itemId: item.id,
      name: item.name,
      kind: item.kind,
      rarity: item.rarity as Rarity,
      pity: at,
      result:
        item.rarity === 5 && pool.roll && result !== "auto" && (result !== "radiance" || canRadiance)
          ? result
          : undefined,
    });
    setAdded(`Added ${item.name}.`);
    setItemId("");
    setPity("");
    setResult("auto");
  }

  return (
    <div className="space-y-10">
      {pulling ? (
        <TenPull
          type={type}
          types={BANNER_ORDER}
          onType={changeType}
          onClose={(summary) => {
            setPulling(false);
            setAdded(summary);
          }}
        />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <button
            type="button"
            className="btn btn-primary gap-2 max-sm:w-full"
            onClick={() => {
              setAdded(undefined);
              setPulling(true);
            }}
          >
            <Star className="size-4" />
            Ten-pull right now
          </button>
          <Tabs label="What to add" options={[...MODES]} value={mode} onChange={setMode} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Banner type" id="manual-type">
              <select
                id="manual-type"
                className="field"
                value={type}
                onChange={(e) => changeType(e.target.value as BannerType)}
              >
                {BANNER_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {BANNER_NAMES[t]}
                  </option>
                ))}
              </select>
            </Field>
            {mode === "item" && banners.length > 0 && (
              <Field label="Banner (optional)" id="manual-banner">
                <select
                  id="manual-banner"
                  className="field"
                  value={bannerId}
                  onChange={(e) => changeBanner(e.target.value)}
                >
                  <option value="">No specific banner</option>
                  {banners.map((b) => (
                    <option key={bannerKey(b)} value={bannerKey(b)}>
                      {bannerTitle(b, index)}, {b.version} ({formatDate(range(b).from)})
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {mode === "item" && (
              <Field
                label={dateOptional ? "Date and time (optional)" : "Date and time (server time)"}
                id="manual-time"
                hint={
                  banner
                    ? `Server time. ${formatDate(limits.from)}, ${limits.from.slice(11)} to ${formatDate(limits.to)}, ${limits.to.slice(11)}`
                    : type === "100"
                      ? "Server time. Leave blank if you don't know when you pulled on Beginners' Wish."
                      : undefined
                }
              >
                <input
                  id="manual-time"
                  type="datetime-local"
                  className="field"
                  min={limits.from}
                  max={limits.to}
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setTimeEdited(e.target.value !== "");
                  }}
                />
              </Field>
            )}
          </div>
          {mode === "untracked" ? (
            <Field
              label="How many 3★s"
              id="manual-count"
              hint="They go on top of the list below as your newest pulls. To put them anywhere else, change the numbers in the list."
            >
              <input
                id="manual-count"
                className="field sm:max-w-48"
                inputMode="numeric"
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </Field>
          ) : (
            <>
              <Field label="Character or weapon" id="manual-item">
                <ItemSelect
                  id="manual-item"
                  labelId="manual-item-label"
                  items={choices}
                  value={itemId}
                  onChange={setItemId}
                />
              </Field>
              {featured.length > 0 && (
                <FeaturedPicks
                  items={featured}
                  selected={item}
                  label={banner ? "Featured on this banner" : "Featured on that date"}
                  onPick={setItemId}
                />
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Pity (optional)"
                  id="manual-pity"
                  hint="How many pulls it took. The pulls in between are counted for you."
                >
                  <input
                    id="manual-pity"
                    className="field"
                    inputMode="numeric"
                    placeholder={`1 to ${maxPity}`}
                    value={pity}
                    onChange={(e) => setPity(e.target.value)}
                  />
                </Field>
                {pool.roll && item?.rarity !== 4 && (
                  <Field label={`${pool.roll} result`} id="manual-result">
                    <select
                      id="manual-result"
                      className="field"
                      value={result}
                      onChange={(e) => setResult(e.target.value as FiveStarResult | "auto")}
                    >
                      <option value="auto">Work it out for me</option>
                      <option value="won">Won {pool.roll}</option>
                      <option value="lost">
                        {pool.id === "weapon" ? "Lost (off-banner / wrong weapon)" : `Lost ${pool.roll}`}
                      </option>
                      <option value="guaranteed">Guaranteed</option>
                      {canRadiance && <option value="radiance">Capturing Radiance</option>}
                    </select>
                  </Field>
                )}
              </div>
            </>
          )}
          <ErrorNote>{error}</ErrorNote>
          <div className="flex items-center gap-4">
            <button className="btn btn-primary">{mode === "item" ? "Add wish" : "Add 3★s"}</button>
            <p role="status">{added}</p>
          </div>
        </form>
      )}
      <ManualList pool={pool.id} onPool={(id) => changeType(getPool(id).queryType)} />
    </div>
  );
}

function FeaturedPicks({
  items,
  selected,
  label,
  onPick,
}: {
  items: Item[];
  selected?: Item;
  label: string;
  onPick: (itemId: string) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((i) => (
          <button
            key={i.id}
            type="button"
            title={i.name}
            aria-label={i.name}
            aria-pressed={selected?.id === i.id}
            onClick={() => onPick(i.id)}
            className="rounded outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-accent"
          >
            <Portrait item={i} name={i.name} rarity={i.rarity} size={48} />
          </button>
        ))}
      </div>
    </div>
  );
}
