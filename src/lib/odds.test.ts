import { describe, expect, it } from "vitest";
import {
  chanceFraction,
  chanceWithin,
  chosenWeaponChanceWithin,
  expectedEarlyRate,
  expectedRemaining,
  featuredChanceWithin,
  luckierThan,
  pityDistribution,
  rollLuckierThan,
} from "./odds";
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

  it("estimates remaining pulls and featured odds", () => {
    expect(Math.abs(expectedRemaining(0, "character") - getPool("character").expectedPity!)).toBeLessThan(1);
    expect(expectedRemaining(89, "character")).toBe(1);
    expect(featuredChanceWithin(10, 40, true, "character")).toBeCloseTo(chanceWithin(10, 40, "character"));
    expect(featuredChanceWithin(1, 89, false, "character")).toBeCloseTo(0.5);
    expect(featuredChanceWithin(180, 0, false, "character")).toBeCloseTo(1);
    expect(featuredChanceWithin(10, 40, false, "character", { radiance: 3 })).toBeCloseTo(
      chanceWithin(10, 40, "character"),
    );
    expect(featuredChanceWithin(1, 89, false, "character", { radiance: 2 })).toBeCloseTo(0.55);
    expect(chosenWeaponChanceWithin(1, 79, false, 0, 1)).toBeCloseTo(0.375);
    expect(chosenWeaponChanceWithin(1, 79, true, 0, 1)).toBeCloseTo(0.5);
    expect(chosenWeaponChanceWithin(1, 79, false, 1, 1)).toBeCloseTo(1);
    expect(chosenWeaponChanceWithin(160, 0, false, 0, 1)).toBeCloseTo(1);
    expect(chosenWeaponChanceWithin(160, 0, false, 0, 2)).toBeLessThan(1);
    expect(chosenWeaponChanceWithin(240, 0, false, 0, 2)).toBeCloseTo(1);
    expect(expectedEarlyRate("character")).toBeCloseTo(0.3555, 3);
    expect(expectedEarlyRate("beginner")).toBeUndefined();
  });

  it("ranks 50/50 luck symmetrically", () => {
    expect(rollLuckierThan(5, 5, 0.5)).toBeCloseTo(0.5);
    expect(rollLuckierThan(6, 0, 0.5)).toBeGreaterThan(0.95);
    expect(rollLuckierThan(0, 6, 0.5)).toBeLessThan(0.05);
  });

  it("formats probabilities as readable fractions", () => {
    expect(chanceFraction(0.006)).toBe("1/167");
    expect(chanceFraction(0.0584)).toBe("1/17");
    expect(chanceFraction(0.25)).toBe("1/4");
    expect(chanceFraction(0.5)).toBe("1/2");
    expect(chanceFraction(0.75)).toBe("3/4");
    expect(chanceFraction(0.95)).toBe("19/20");
    expect(chanceFraction(0.9995)).toBe(">999/1000");
    expect(chanceFraction(0)).toBeUndefined();
    expect(chanceFraction(1)).toBeUndefined();
  });
});
