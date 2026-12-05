import { monthName, shortDate, streaks } from "../stats";
import { doc, r, text } from "../svg";
import type { Theme } from "../theme";
import type { ContributionDay, GithubData } from "../types";

const W = 880;
const LEFT = 58;
const RIGHT = 28;
const GRID_TOP = 86;
const COLS = 53;
const PITCH = (W - LEFT - RIGHT) / COLS;
const CELL = PITCH - 3;

/** GitHub's own contribution colours, empty plus four levels. */
export const GITHUB_GREENS = {
  dark: ["#151b23", "#033a16", "#196c2e", "#2ea043", "#56d364"],
  light: ["#eff2f5", "#aceebb", "#4ac26b", "#2da44e", "#116329"],
} as const;

/** Grid position of a date: Sunday-first week number and weekday. */
function cellOf(date: string): { week: number; dow: number } {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000) + 4; // 1970-01-01 was a Thursday
  return { week: Math.floor(day / 7), dow: day % 7 };
}

/**
 * The busiest days, for the highlight rings. Ties keep calendar order, and a day touching one
 * already picked is skipped so rings never overlap.
 */
export function busiest(days: ContributionDay[], n: number): ContributionDay[] {
  const picked: { day: ContributionDay; week: number; dow: number }[] = [];
  const sorted = days.filter((d) => d.count > 0).sort((a, b) => b.count - a.count || a.date.localeCompare(b.date));
  for (const day of sorted) {
    if (picked.length >= n) break;
    const c = cellOf(day.date);
    if (picked.some((p) => Math.abs(p.week - c.week) <= 1 && Math.abs(p.dow - c.dow) <= 1)) continue;
    picked.push({ day, ...c });
  }
  return picked.map((p) => p.day);
}

/** The contribution calendar drawn like GitHub's, with the busiest days ringed. */
export function contributions(gh: GithubData, t: Theme): string {
  const greens = GITHUB_GREENS[t.mode];
  const weeks = gh.weeks.slice(-COLS);
  const s = streaks(gh.weeks);
  const gridBottom = GRID_TOP + 7 * PITCH;
  const statsTop = gridBottom + 30;
  const H = statsTop + 64;
  const highlight = new Set(busiest(weeks.flat(), 6).map((d) => d.date));

  const cells: string[] = [];
  const rings: string[] = [];
  weeks.forEach((week, wi) => {
    for (const day of week) {
      // A partial first week starts mid-column; place days by weekday, not array index.
      const dow = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const x = LEFT + wi * PITCH;
      const y = GRID_TOP + dow * PITCH;
      const lv = Math.max(0, Math.min(4, day.level));
      cells.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(CELL)}" height="${r(CELL)}" rx="2.5" fill="${greens[lv]}"/>`);
      if (highlight.has(day.date)) {
        const cx = x + CELL / 2;
        const cy = y + CELL / 2;
        rings.push(
          `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(CELL * 0.95)}" fill="none" stroke="${greens[4]}" stroke-width="1.6" opacity=".85" class="tw" style="animation-delay:${r((wi % 8) / 2)}s"/>`,
        );
      }
    }
  });

  // Month labels above the first column of each month, like GitHub.
  const months: string[] = [];
  let last = "";
  weeks.forEach((week, wi) => {
    const first = week.find((d) => Number(d.date.slice(8, 10)) <= 7) ?? week[0];
    if (!first) return;
    const m = first.date.slice(0, 7);
    if (m !== last && Number(first.date.slice(8, 10)) <= 7 && wi < weeks.length - 1) {
      months.push(text(LEFT + wi * PITCH, GRID_TOP - 10, monthName(first.date), { size: 11, fill: t.muted }));
    }
    last = m;
  });

  const days = ([[1, "Mon"], [3, "Wed"], [5, "Fri"]] as const)
    .map(([d, l]) => text(LEFT - 10, GRID_TOP + d * PITCH + CELL * 0.75, l, { size: 11, fill: t.muted, anchor: "end" }))
    .join("");

  // "Less ■■■■■ More" legend, top right.
  const lx = W - RIGHT - 5 * 15 - 34;
  const legend =
    text(lx - 8, 43, "Less", { size: 11, fill: t.muted, anchor: "end" }) +
    greens.map((g, i) => `<rect x="${lx + i * 15}" y="33" width="11" height="11" rx="2.5" fill="${g}"/>`).join("") +
    text(lx + 5 * 15 + 4, 43, "More", { size: 11, fill: t.muted });

  const stats = [
    { value: `${s.longest} days`, label: "longest streak" },
    { value: `${s.current} days`, label: "current streak" },
    { value: s.best ? s.best.count.toLocaleString("en-US") : "—", label: s.best ? `best day · ${shortDate(s.best.date)}` : "best day" },
    { value: String(s.activeDays), label: "active days" },
  ];
  const colW = (W - 56) / stats.length;
  const statSvg =
    `<line x1="28" y1="${r(statsTop - 10)}" x2="${W - 28}" y2="${r(statsTop - 10)}" stroke="${t.edge}"/>` +
    stats
      .map((st, i) => {
        const x = 28 + i * colW + (i ? 18 : 2);
        return (
          (i ? `<line x1="${r(28 + i * colW)}" y1="${r(statsTop + 4)}" x2="${r(28 + i * colW)}" y2="${r(statsTop + 44)}" stroke="${t.edge}"/>` : "") +
          text(x, statsTop + 26, st.value, { size: 21, weight: 750, fill: t.text, spacing: "-.02em" }) +
          text(x, statsTop + 44, st.label.toUpperCase(), { size: 10, fill: t.muted, mono: true, spacing: ".06em" })
        );
      })
      .join("");

  const body =
    text(28, 44, `${gh.totalContributions.toLocaleString("en-US")} contributions in the last year`, {
      size: 15,
      weight: 650,
      fill: t.text,
    }) +
    legend +
    months.join("") +
    days +
    cells.join("") +
    rings.join("") +
    statSvg;

  return doc({
    width: W,
    height: H,
    label: `${gh.totalContributions} contributions in the last year. Longest streak ${s.longest} days, current streak ${s.current} days.`,
    theme: t,
    body,
  });
}
