import { describe, expect, it } from "vitest";
import { chanceWithin, luckierThan, pityDistribution } from "./odds";
import { getPool } from "./pools";

describe("odds", () => {
  it("averages out to HoYoverse's published rates", () => {
    for (const pool of ["character", "weapon", "standard"] as const) {
      const chances = pityDistribution(pool);
      expect(chances.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      const average = chances.reduce((sum, chance, pull) => sum + chance * pull, 0);
      expect(Math.abs(average - getPool(pool).expectedPity!)).toBeLessThan(1);
    }
  });

  it("gives the chance over the next few pulls", () => {
    expect(chanceWithin(1, 0, "character")).toBeCloseTo(0.006);
    expect(chanceWithin(1, 89, "character")).toBe(1);
    expect(chanceWithin(10, 70, "character")).toBeGreaterThan(0.8);
  });

  it("ranks luck between 0 and 1", () => {
    expect(luckierThan([10, 12], "character")).toBeGreaterThan(0.95);
    expect(luckierThan([88, 89, 87], "character")).toBeLessThan(0.05);
    expect(luckierThan([90], "character") + luckierThan([1], "character")).toBeCloseTo(1, 1);
  });

  it("stays quick for a long history", () => {
    const started = performance.now();
    luckierThan(Array<number>(200).fill(62), "character");
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
