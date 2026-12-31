"use client";

import { useState } from "react";
import { bannerForWish, bannerKey, bannerTitle, findItem } from "@/lib/catalog";
import { db } from "@/lib/db";
import { BANNER_NAMES, getPool, poolOf } from "@/lib/pools";
import { timeInMinute, undatedTime } from "@/lib/reorder";
import { VERSION_5_0_MS } from "@/lib/stats";
import { formatDate, momentToMs, msToWall, wallToMs } from "@/lib/time";
import type { Banner, BannerType, FiveStarResult, Rarity, Wish } from "@/lib/types";
import { ItemSelect } from "./item-select";
import { useNow, useTracker } from "./tracker";
import { ErrorNote, Field } from "./ui";

const BANNER_ORDER: BannerType[] = ["301", "400", "302", "200", "500", "100"];
const toInput = (ms: number, tz: number) => msToWall(ms, tz).slice(0, 16).replace(" ", "T");

export function WishEditor({ wish, onClose }: { wish: Wish; onClose: () => void }) {
  const { index, tz, wishes } = useTracker();
  const now = useNow();

  const initialBanner = bannerForWish(index.catalog.banners, wish, tz);
  const initialBannerId = initialBanner ? bannerKey(initialBanner) : "";
  const initialMinute = wish.undated ? "" : wish.time.slice(0, 16).replace(" ", "T");
  const initialItem = findItem(index, wish.itemId, wish.name);

  const [type, setType] = useState<BannerType>(wish.type);
  const [bannerId, setBannerId] = useState(initialBannerId);
  const [time, setTime] = useState(initialMinute);
  const [timeEdited, setTimeEdited] = useState(!wish.undated);
  const [itemId, setItemId] = useState(initialItem?.id ?? wish.itemId);
  const [pity, setPity] = useState(wish.pity !== undefined ? String(wish.pity) : "");
  const [result, setResult] = useState<FiveStarResult | "auto">(wish.result ?? "auto");
  const [error, setError] = useState<string>();

  const pool = getPool(poolOf(type));
  const item = index.byId.get(itemId);
  const rarity = (item?.rarity ?? wish.rarity) as Rarity;
  const maxPity = rarity === 4 ? 10 : pool.hardPity;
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
  const featured = banner ? [...banner.five, ...banner.four] : [];

  const targetMs = time
    ? wallToMs(time, tz)
    : banner
      ? momentToMs(banner.start, tz)
      : wallToMs(wish.time, tz);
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

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);

    if (!item && !wish.name) return setError("Choose a character or weapon.");

    let wishTime: string;
    let undated: true | undefined;
    if (time) {
      if (wallToMs(time, tz) > now) return setError("That time hasn't happened yet on your server.");
      if (banner && (time < limits.from || time > limits.to)) {
        return setError("That's outside the dates this banner ran. Change the time, or choose no specific banner.");
      }
      if (!wish.undated && time === initialMinute) {
        wishTime = wish.time;
      } else {
        wishTime = timeInMinute(
          time.replace("T", " "),
          wishes.filter((w) => w.source === "manual" && w.id !== wish.id),
        );
      }
    } else {
      if (!dateOptional) return setError("Choose a date and time.");
      if (wish.undated && bannerId === initialBannerId && type === wish.type) {
        wishTime = wish.time;
      } else {
        const poolManual = wishes.filter((w) => w.source === "manual" && w.id !== wish.id && poolOf(w.type) === pool.id);
        if (banner) {
          const startMs = momentToMs(banner.start, tz);
          const endMs = Math.min(momentToMs(banner.end, tz), now);
          const anchorMs = Math.min(startMs + 3_600_000, endMs);
          wishTime = undatedTime(msToWall(anchorMs, tz), msToWall(startMs, tz), msToWall(endMs, tz), poolManual);
        } else {
          wishTime = undatedTime("2020-09-28 01:00:00", "2020-09-28 00:00:00", msToWall(now, tz), poolManual);
        }
      }
      undated = true;
    }

    let nextPity: number | undefined = wish.pity;
    if (wish.source === "manual") {
      nextPity = pity === "" ? undefined : Number(pity);
      if (nextPity !== undefined && (!Number.isInteger(nextPity) || nextPity < 1 || nextPity > maxPity)) {
        return setError(`Pity for a ${rarity}★ here goes from 1 to ${maxPity}.`);
      }
    }

    const nextResult: FiveStarResult | undefined =
      rarity === 5 && pool.roll && result !== "auto" && (result !== "radiance" || canRadiance) ? result : undefined;

    const updated: Wish = {
      ...wish,
      type,
      itemId: item?.id ?? wish.itemId,
      name: item?.name ?? wish.name,
      kind: item?.kind ?? wish.kind,
      rarity,
      time: wishTime,
      pity: nextPity,
      result: nextResult,
      undated,
    };
    if (updated.pity === undefined) delete updated.pity;
    if (updated.result === undefined) delete updated.result;
    if (updated.undated === undefined) delete updated.undated;

    try {
      await db.wishes.put(updated);
    } catch {
      return setError("That change couldn't be saved. Try again.");
    }
    onClose();
  }

  const prefix = `edit-${wish.id}`;

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Banner type" id={`${prefix}-type`}>
          <select
            id={`${prefix}-type`}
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
        {banners.length > 0 && (
          <Field label="Banner (optional)" id={`${prefix}-banner`}>
            <select
              id={`${prefix}-banner`}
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
        <Field
          label={dateOptional ? "Date and time (optional)" : "Date and time (server time)"}
          id={`${prefix}-time`}
          hint={
            banner
              ? `${formatDate(limits.from)}, ${limits.from.slice(11)} to ${formatDate(limits.to)}, ${limits.to.slice(11)}`
              : undefined
          }
        >
          <input
            id={`${prefix}-time`}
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
        <Field label="Character or weapon" id={`${prefix}-item`}>
          <ItemSelect
            id={`${prefix}-item`}
            labelId={`${prefix}-item-label`}
            items={choices}
            featured={featured}
            value={itemId}
            onChange={setItemId}
          />
        </Field>
        {wish.source === "manual" && (
          <Field label="Pity (optional)" id={`${prefix}-pity`}>
            <input
              id={`${prefix}-pity`}
              className="field"
              inputMode="numeric"
              placeholder={`1 to ${maxPity}`}
              value={pity}
              onChange={(e) => setPity(e.target.value)}
            />
          </Field>
        )}
        {pool.roll && rarity === 5 && (
          <Field label={`${pool.roll} result`} id={`${prefix}-result`}>
            <select
              id={`${prefix}-result`}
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
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-3">
        <button className="btn btn-primary">Save</button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
