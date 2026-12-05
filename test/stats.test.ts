import { expect, test } from "bun:test";
import { shortDate, streaks } from "../src/stats";
import type { ContributionDay } from "../src/types";

function days(counts: number[], start = "2026-01-01"): ContributionDay[][] {
  const base = new Date(`${start}T00:00:00Z`).getTime();
  const list = counts.map((count, i) => ({
    date: new Date(base + i * 86_400_000).toISOString().slice(0, 10),
    count,
    level: count ? 1 : 0,
  }));
  return [list];
}

test("longest and current streaks", () => {
  const s = streaks(days([1, 1, 1, 0, 2, 5, 1]));
  expect(s.longest).toBe(3);
  expect(s.current).toBe(3);
  expect(s.best?.count).toBe(5);
  expect(s.activeDays).toBe(6);
});

test("a zero today doesn't break the current streak", () => {
  expect(streaks(days([1, 1, 0])).current).toBe(2);
});

test("a zero yesterday does", () => {
  expect(streaks(days([1, 1, 0, 0])).current).toBe(0);
});

test("an empty calendar is all zeros", () => {
  expect(streaks([])).toEqual({ longest: 0, current: 0, best: null, activeDays: 0 });
});

test("order of weeks doesn't matter", () => {
  const [w] = days([3, 0, 1, 1]);
  expect(streaks([w!.slice(2), w!.slice(0, 2)]).current).toBe(2);
});

test("shortDate", () => {
  expect(shortDate("2026-11-21")).toBe("Nov 21");
});
