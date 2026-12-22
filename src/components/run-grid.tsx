import type { PoolInfo } from "@/lib/pools";
import type { PoolStats } from "@/lib/stats";
import { Star } from "./ui";

type Mark = 3 | 4 | "unknown" | "next" | "soft" | "ahead";

/** Every pull since the last 5★, ten to a row like a ten-pull, up to hard pity. */
export function RunGrid({ run, pool }: { run: PoolStats["run"]; pool: PoolInfo }) {
  const marks = Array.from({ length: pool.hardPity }, (_, i): Mark => {
    if (i < run.length) return run[i] ?? "unknown";
    if (i === run.length) return "next";
    return pool.softPity && i + 1 >= pool.softPity ? "soft" : "ahead";
  });
  const fours = run.filter((r) => r === 4).length;
  const unknown = run.filter((r) => r === null).length;

  return (
    <div>
      <div
        role="img"
        aria-label={`${run.length} pulls since the last 5★, including ${fours} 4★s. ${pool.hardPity - run.length} left until hard pity.`}
        className="grid w-fit grid-cols-[repeat(10,1.125rem)] gap-1"
      >
        {marks.map((mark, i) => (
          <span key={i} className="grid size-4.5 place-items-center">
            <Pip mark={mark} order={i} />
          </span>
        ))}
      </div>
      <ul className="mt-4 flex max-w-64 flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <LegendItem mark={3} label="3★" />
        <LegendItem mark={4} label="4★" />
        {unknown > 0 && <LegendItem mark="unknown" label="Not recorded" />}
        {pool.softPity && <LegendItem mark="soft" label="Soft pity" />}
      </ul>
    </div>
  );
}

function LegendItem({ mark, label }: { mark: Mark; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <Pip mark={mark} />
      {label}
    </li>
  );
}

const PIPS: Record<Exclude<Mark, 4>, string> = {
  3: "size-2.5 bg-pip-three",
  unknown: "size-2.5 bg-unknown",
  next: "size-3.5 border-2 border-fg",
  soft: "size-2.5 border-2 border-mark",
  ahead: "size-1.5 bg-muted opacity-50",
};

/** Pips that stand for real pulls pop in one after another. */
function Pip({ mark, order }: { mark: Mark; order?: number }) {
  const pulled = mark === 3 || mark === 4 || mark === "unknown";
  const animation = pulled && order !== undefined ? { animationDelay: `${order * 7}ms` } : undefined;
  const pop = animation ? "pop" : "";
  if (mark === 4) {
    return (
      <span className={pop} style={animation}>
        <Star className="size-4.5 text-pip-four" />
      </span>
    );
  }
  return <span className={`rounded-full ${PIPS[mark]} ${pop}`} style={animation} />;
}
