import type { ContributionDay } from "./types";

export interface Streaks {
  longest: number;
  current: number;
  best: ContributionDay | null;
  activeDays: number;
}

/**
 * Streaks over the calendar. Today counting zero doesn't break the current streak, since the
 * day isn't over yet; the streak runs back from yesterday instead.
 */
export function streaks(weeks: ContributionDay[][]): Streaks {
  const days = weeks.flat().sort((a, b) => a.date.localeCompare(b.date));
  let longest = 0;
  let run = 0;
  let best: ContributionDay | null = null;
  let activeDays = 0;
  for (const d of days) {
    if (d.count > 0) {
      run++;
      activeDays++;
      longest = Math.max(longest, run);
      if (!best || d.count > best.count) best = d;
    } else {
      run = 0;
    }
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i]!;
    if (d.count > 0) current++;
    else if (i === days.length - 1) continue;
    else break;
  }
  return { longest, current, best, activeDays };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthName(date: string): string {
  return MONTHS[Number(date.slice(5, 7)) - 1] ?? "";
}

export function shortDate(date: string): string {
  return `${monthName(date)} ${Number(date.slice(8, 10))}`;
}
