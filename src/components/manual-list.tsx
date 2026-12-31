"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Fragment, useState } from "react";
import { bannerForWish, bannerTitle, versionAt } from "@/lib/catalog";
import { db, newManualId } from "@/lib/db";
import { pageAfter } from "@/lib/history-pages";
import { BANNER_NAMES, getPool, POOLS, poolOf } from "@/lib/pools";
import { moveEntry, retimeEntry, setDuds, toSlots, type Changes, type Slot } from "@/lib/reorder";
import { computeStats, sortWishes, type Pull } from "@/lib/stats";
import { formatDate, momentToMs, wallToMs } from "@/lib/time";
import type { Item, Pool, Wish } from "@/lib/types";
import { useTracker } from "./tracker";
import { ErrorNote, OutcomeTag, PageDivider, Portrait, Tabs } from "./ui";
import { WishEditor } from "./wish-editor";

/** 4★s and 5★s shown before "Show more". */
const PAGE = 20;
/** Runs of 3★s past any possible pity are drawn as one line. */
const LONGEST_RUN = 100;
const LAUNCH = "2020-09-28 00:00:00";
const LINES_KEY = "manual-list:show-lines";

/** A stretch of the list: an entry, or none at the very top, and the duds pulled just before it. */
interface Stretch {
  entry?: Wish;
  /** Positions in the slot list, counted oldest first. */
  index: number;
  duds: number[];
}

function toStretches(slots: Slot[]): Stretch[] {
  const stretches: Stretch[] = [{ index: slots.length, duds: [] }];
  for (let i = slots.length - 1; i >= 0; i--) {
    const { entry } = slots[i];
    if (entry) stretches.push({ entry, index: i, duds: [] });
    else stretches[stretches.length - 1].duds.push(i);
  }
  return stretches;
}

const dudId = (index: number) => `dud-${index}`;

async function saveChanges({ save, remove }: Changes) {
  await db.transaction("rw", db.wishes, async () => {
    await db.wishes.bulkPut(save);
    await db.wishes.bulkDelete(remove.map((w) => [w.uid, w.id]));
  });
}

export function ManualList({ pool, onPool }: { pool: Pool; onPool: (pool: Pool) => void }) {
  const { account, wishes, stats, index, tz } = useTracker();
  const [limit, setLimit] = useState(PAGE);
  const [editingId, setEditingId] = useState<string>();
  const [showLines, setShowLines] = useState(() => {
    try {
      return localStorage.getItem(LINES_KEY) !== "false";
    } catch {
      return true;
    }
  });
  const [move, setMove] = useState<{ undo: Changes; message: string }>();
  // Holds the new order until the database reports it back, so rows don't jump.
  const [pending, setPending] = useState<{ basedOn: Wish[]; entries: Wish[] }>();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function toggleLines(next: boolean) {
    setShowLines(next);
    try {
      localStorage.setItem(LINES_KEY, String(next));
    } catch {
      // Storage can be blocked.
    }
  }

  const typedIn = wishes.filter((w) => w.source === "manual");
  const isPending = pending?.basedOn === wishes;
  const records = (isPending ? pending.entries : typedIn).filter((w) => poolOf(w.type) === pool);
  const poolStats = isPending
    ? computeStats([...wishes.filter((w) => w.source !== "manual"), ...pending.entries], account, index, tz)[pool]
    : stats[pool];
  const pulls = new Map([...poolStats.fives, ...poolStats.fours].map((p) => [p.wish.id, p]));
  const implied = new Map(isPending ? [] : [...pulls.entries()].map(([id, p]) => [id, p.implied]));
  const slots = toSlots(records, implied);
  const stretches = toStretches(slots);
  const shown = stretches.slice(0, limit + 1);
  const pools = POOLS.filter((p) => p.id === pool || typedIn.some((w) => poolOf(w.type) === p.id));
  if (typedIn.length === 0) return null;

  const createDuds = (): Wish => ({
    uid: account.uid,
    id: newManualId(),
    type: POOLS.find((p) => p.id === pool)!.queryType,
    itemId: "",
    name: "",
    kind: "weapon",
    rarity: 3,
    time: "",
    source: "manual",
    untracked: 1,
  });

  /** The slot that a dragged row, or whatever is under it, stands for. */
  const slotIndex = (id: UniqueIdentifier) => {
    const dud = String(id).match(/^dud-(\d+)$/);
    return dud ? Number(dud[1]) : slots.findIndex((s) => s.entry?.id === id);
  };
  const describe = (id: UniqueIdentifier) => {
    const slot = slotIndex(id);
    return { name: slots[slot]?.entry?.name ?? "entry", place: `pull ${slots.length - slot} of ${slots.length}` };
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${describe(active.id).name}, ${describe(active.id).place}.`,
    onDragOver: ({ active, over }) => (over ? `${describe(active.id).name} is at ${describe(over.id).place}.` : undefined),
    onDragEnd: ({ active }) => `Dropped ${describe(active.id).name}.`,
    onDragCancel: ({ active }) => `${describe(active.id).name} stays where it was.`,
  };

  function bannerCheck(wish: Wish) {
    const banner = bannerForWish(index.catalog.banners, wish, tz);
    const onBanner = (time: string) => {
      if (!banner) return true;
      const ms = wallToMs(time, tz);
      return momentToMs(banner.start, tz) <= ms && ms <= momentToMs(banner.end, tz);
    };
    return { banner, onBanner };
  }

  /** Shows and saves changes. Passing the entry that moved also offers to undo it. */
  async function commit(changes: Changes, moved?: Wish) {
    const { save, remove } = changes;
    if (save.length === 0 && remove.length === 0) return;
    const updates = new Map(save.map((w) => [w.id, w]));
    const gone = new Set(remove.map((w) => w.id));
    const known = new Set(records.map((w) => w.id));
    setPending({
      basedOn: wishes,
      entries: sortWishes([
        ...typedIn.filter((w) => !gone.has(w.id)).map((w) => updates.get(w.id) ?? w),
        ...save.filter((w) => !known.has(w.id)),
      ]),
    });

    if (moved) {
      const { banner, onBanner } = bannerCheck(moved);
      const updated = updates.get(moved.id) ?? moved;
      const time = updated.time;
      setMove({
        undo: {
          save: records.filter((w) => updates.has(w.id) || gone.has(w.id)),
          remove: save.filter((w) => !known.has(w.id)),
        },
        message:
          (updated.undated
            ? `Moved ${moved.name}.`
            : `Moved ${moved.name} to ${formatDate(time)}, ${time.slice(11)}.`) +
          (banner && !onBanner(time)
            ? ` That's outside the ${bannerTitle(banner, index)} banner, so its result may change.`
            : ""),
      });
    } else {
      setMove(undefined);
    }
    try {
      await saveChanges(changes);
    } catch {
      setPending(undefined);
      setMove({ undo: { save: [], remove: [] }, message: "That change couldn't be saved. Try again." });
    }
  }

  function drop({ active, over }: DragEndEvent) {
    const wish = records.find((w) => w.id === active.id);
    if (!wish || !over) return;
    const { onBanner } = bannerCheck(wish);
    void commit(moveEntry(records, implied, wish.id, slotIndex(over.id), createDuds, onBanner), wish);
  }

  const retime = (wish: Wish, time: string) =>
    void commit(retimeEntry(records, implied, wish.id, time, createDuds), wish);

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Typed in so far</h2>
        {pools.length > 1 && <Tabs label="Wish history" options={pools} value={pool} onChange={onPool} />}
      </div>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="max-w-prose text-sm text-muted">
          {showLines
            ? "Newest first, five to a page like the in-game wish history. Each thin line is a 3★. Drag an entry to its place among them, type how many 3★s came in between, or click its date to change it."
            : "Newest first. Drag an entry to reorder it, type how many 3★s came in between, or click its date to change it."}
        </p>
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm">
          <input
            id="manual-show-lines"
            type="checkbox"
            className="size-4 accent-(--accent)"
            checked={showLines}
            onChange={(e) => toggleLines(e.target.checked)}
          />
          Show 3★ lines and pages
        </label>
      </div>
      <div role="status" className="empty:hidden">
        {move && (
          <p className="mb-3">
            {move.message}{" "}
            {move.undo.save.length > 0 && (
              <button
                className="font-medium underline"
                onClick={() => {
                  void saveChanges(move.undo);
                  setMove(undefined);
                }}
              >
                Undo
              </button>
            )}
          </p>
        )}
      </div>
      {records.length === 0 ? (
        <p className="text-muted">Nothing typed in for this banner type yet.</p>
      ) : (
        <DndContext
          id="manual-entries"
          sensors={sensors}
          accessibility={{ announcements }}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis, restrictToParentElement]}
          onDragEnd={drop}
        >
          <SortableContext
            items={shown.flatMap(({ entry, duds }) => [
              ...(entry && entry.id !== editingId ? [entry.id] : []),
              ...(showLines && duds.length <= LONGEST_RUN ? duds.map(dudId) : []),
            ])}
            strategy={verticalListSortingStrategy}
          >
            <ul>
              {shown.map(({ entry, index: at, duds }, i) => {
                const entryBanner = entry ? bannerForWish(index.catalog.banners, entry, tz) : undefined;
                const entryVersion = entry && !entryBanner ? versionAt(index.catalog.banners, entry, tz) : undefined;
                const bannerLabel = entryBanner
                  ? `${bannerTitle(entryBanner, index)} (${entryBanner.version})`
                  : entryVersion
                    ? `v${entryVersion}`
                    : undefined;
                return (
                  <Fragment key={entry?.id ?? "top"}>
                    {entry && (
                      <>
                        {editingId === entry.id ? (
                          <li className="panel my-1 p-4">
                            <WishEditor wish={entry} onClose={() => setEditingId(undefined)} />
                          </li>
                        ) : (
                          <Row
                            wish={entry}
                            pull={pulls.get(entry.id)}
                            item={index.byId.get(entry.itemId)}
                            bannerLabel={bannerLabel}
                            tz={tz}
                            onEdit={() => {
                              setMove(undefined);
                              setEditingId(entry.id);
                            }}
                            onRetime={(time) => retime(entry, time)}
                            onDelete={() => {
                              setMove(undefined);
                              void db.wishes.delete([entry.uid, entry.id]);
                            }}
                          />
                        )}
                        {showLines && <PageBreak pulls={slots.length - at} />}
                      </>
                    )}
                    <DudCount
                      key={duds.length}
                      count={duds.length}
                      newer={entry?.name}
                      older={stretches[i + 1]?.entry?.name}
                      onChange={(count) => void commit(setDuds(records, implied, entry?.id, count, createDuds))}
                    />
                    {showLines &&
                      (duds.length > LONGEST_RUN ? (
                        <li className="py-2 pl-10" aria-hidden>
                          <span className="block h-2 rounded-full bg-pip-three" />
                        </li>
                      ) : (
                        duds.map((slot) => (
                          <Fragment key={slot}>
                            <DudLine id={dudId(slot)} />
                            <PageBreak pulls={slots.length - slot} />
                          </Fragment>
                        ))
                      ))}
                  </Fragment>
                );
              })}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      {shown.length < stretches.length && (
        <button className="btn mt-4" onClick={() => setLimit(limit + PAGE)}>
          Show more
        </button>
      )}
    </section>
  );
}

/** Marks where the wish history turns to its next page. */
function PageBreak({ pulls }: { pulls: number }) {
  const page = pageAfter(pulls);
  if (!page) return null;
  return (
    <li className="py-1.5">
      <PageDivider page={page} />
    </li>
  );
}

/** One 3★. It can't be picked up, but entries can be dropped on either side of it. */
function DudLine({ id }: { id: string }) {
  const { setNodeRef, transform, transition } = useSortable({ id, disabled: { draggable: true } });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="flex h-3 items-center pl-10"
      data-dud
      aria-hidden
    >
      <span className="h-1 w-full rounded-full bg-pip-three" />
    </li>
  );
}

/** How many 3★s came between two entries. */
function DudCount({
  count,
  newer,
  older,
  onChange,
}: {
  count: number;
  newer?: string;
  older?: string;
  onChange: (count: number) => void;
}) {
  const [draft, setDraft] = useState(String(count));
  const where =
    newer && older ? `between ${newer} and ${older}` : newer ? `before ${newer}` : older ? `after ${older}` : "in total";

  function save() {
    const next = Number(draft);
    if (draft === "" || !Number.isInteger(next) || next < 0 || next > 1000) return setDraft(String(count));
    if (next !== count) onChange(next);
  }

  return (
    <li className="flex items-center gap-2 py-1.5 pl-10 text-sm">
      <input
        type="number"
        min={0}
        max={1000}
        inputMode="numeric"
        aria-label={`3★ pulls ${where}`}
        className="dud-count"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setDraft(String(count));
        }}
      />
      × 3★
    </li>
  );
}

function Row({
  wish,
  pull,
  item,
  bannerLabel,
  tz,
  onEdit,
  onRetime,
  onDelete,
}: {
  wish: Wish;
  pull?: Pull;
  item?: Item;
  bannerLabel?: string;
  tz: number;
  onEdit: () => void;
  onRetime: (time: string) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: wish.id,
  });
  const fivePity = pull ? `${pull.pity5}${pull.atLeast5 ? "+" : ""}` : undefined;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`panel my-1 flex items-center gap-3 py-2 pr-4 pl-1 ${isDragging ? "relative z-10 border-mark! bg-surface! shadow-lg" : ""}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${wish.name}`}
        className="grid h-10 w-7 shrink-0 cursor-grab touch-none place-items-center text-muted hover:text-fg active:cursor-grabbing"
      >
        <svg viewBox="0 0 10 16" className="h-4" fill="currentColor" aria-hidden>
          <path d="M1 1h3v3H1zM6 1h3v3H6zM1 6.500h3v3H1zM6 6.500h3v3H6zM1 12h3v3H1zM6 12h3v3H6z" />
        </svg>
      </button>
      <Portrait item={item} name={wish.name} rarity={wish.rarity} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>
            <span className="font-semibold">{wish.name}</span>
            {fivePity && (
              <span className="tabular-nums">
                {wish.rarity === 4 ? ` at 5★ pity ${fivePity}` : ` at pity ${fivePity}`}
              </span>
            )}
          </span>
          {pull && <OutcomeTag outcome={pull.outcome} roll={getPool(poolOf(wish.type)).roll} />}
        </div>
        <div className="text-sm text-muted">
          {BANNER_NAMES[wish.type]}
          {bannerLabel && `, ${bannerLabel}`}, <EditableTime wish={wish} tz={tz} onSave={onRetime} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <button type="button" className="text-sm underline" aria-label={`Edit ${wish.name}`} onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="text-sm text-danger underline" aria-label={`Delete ${wish.name}`} onClick={onDelete}>
          Delete
        </button>
      </div>
    </li>
  );
}

/** Shows an entry's date, and turns into an input in the same place when clicked. */
function EditableTime({ wish, tz, onSave }: { wish: Wish; tz: number; onSave: (time: string) => void }) {
  // Undefined while the date is only being shown.
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();

  function close() {
    setDraft(undefined);
    setError(undefined);
  }

  function save() {
    if (draft === undefined) return;
    if (!draft) return wish.undated ? close() : setError("Enter a full date and time.");
    // Browsers leave the seconds out when they're zero.
    const time = draft.replace("T", " ").padEnd(19, ":00");
    if (time < LAUNCH) return setError("That's before the game came out.");
    if (wallToMs(time, tz) > Date.now()) return setError("That time hasn't happened yet on your server.");
    close();
    onSave(time);
  }

  if (draft === undefined) {
    return (
      <button
        type="button"
        aria-label={
          wish.undated
            ? `Set date of ${wish.name}`
            : `Change date of ${wish.name}, ${formatDate(wish.time)}, ${wish.time.slice(11)}`
        }
        className="tabular-nums underline decoration-dotted underline-offset-4 hover:text-fg"
        onClick={() => setDraft(wish.undated ? "" : wish.time.replace(" ", "T"))}
      >
        {wish.undated ? "No date" : `${formatDate(wish.time)}, ${wish.time.slice(11)}`}
      </button>
    );
  }

  return (
    <>
      <input
        id={`date-${wish.id}`}
        type="datetime-local"
        step={1}
        aria-label={`Date of ${wish.name} (server time)`}
        aria-invalid={error !== undefined}
        className="rounded-sm bg-raised px-1 text-fg tabular-nums"
        autoFocus
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(undefined);
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") close();
        }}
      />
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}
