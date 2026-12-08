import { monthName, shortDate, streaks } from "../stats";
import { doc, r, text } from "../svg";
import type { Theme } from "../theme";
import type { GithubData } from "../types";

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

/** Width of the band of light that sweeps across the grid. */
const SWEEP = 170;

/**
 * The contribution calendar drawn like GitHub's. A soft band of light sweeps across the cells
 * every few seconds: a gradient rect slides under a mask cut to the cell shapes, so the shimmer
 * only touches the squares (and only days that exist), never the gaps between them.
 */
export function contributions(gh: GithubData, t: Theme): string {
  const greens = GITHUB_GREENS[t.mode];
  const weeks = gh.weeks.slice(-COLS);
  const s = streaks(gh.weeks);
  const gridBottom = GRID_TOP + 7 * PITCH;
  const statsTop = gridBottom + 30;
  const H = statsTop + 64;
  const gridW = weeks.length * PITCH;
  const gridH = 7 * PITCH;

  const cells: string[] = [];
  const missing: string[] = [];
  weeks.forEach((week, wi) => {
    const present = new Set<number>();
    for (const day of week) {
      // A partial first week starts mid-column; place days by weekday, not array index.
      const dow = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const x = LEFT + wi * PITCH;
      const y = GRID_TOP + dow * PITCH;
      const lv = Math.max(0, Math.min(4, day.level));
      present.add(dow);
      cells.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(CELL)}" height="${r(CELL)}" rx="2.5" fill="${greens[lv]}"/>`);
    }
    // Days not in the calendar yet (the current week) are cut out of the shimmer mask.
    for (let dow = 0; dow < 7; dow++) {
      if (!present.has(dow)) {
        missing.push(`<rect x="${r(LEFT + wi * PITCH - 1)}" y="${r(GRID_TOP + dow * PITCH - 1)}" width="${r(PITCH)}" height="${r(PITCH)}" fill="#000"/>`);
      }
    }
  });

  // A green glow rather than white, so the sweep brightens the greens instead of washing them out.
  const [shineColor, shine] = t.mode === "dark" ? ["#7ee787", 0.5] : ["#2da44e", 0.38];
  const defs =
    // Unrounded pitch: a rounded tile would drift about 1px off the cells by the last column.
    `<pattern id="cell" patternUnits="userSpaceOnUse" x="${LEFT}" y="${GRID_TOP}" width="${PITCH.toFixed(4)}" height="${PITCH.toFixed(4)}">` +
    `<rect width="${CELL.toFixed(4)}" height="${CELL.toFixed(4)}" rx="2.5" fill="#fff"/></pattern>` +
    `<mask id="cells" maskUnits="userSpaceOnUse" x="${LEFT}" y="${GRID_TOP}" width="${r(gridW)}" height="${r(gridH)}">` +
    `<rect x="${LEFT}" y="${GRID_TOP}" width="${r(gridW)}" height="${r(gridH)}" fill="url(#cell)"/>${missing.join("")}</mask>` +
    `<linearGradient id="shine" x1="0" y1="0" x2="1" y2=".35">` +
    `<stop offset="0" stop-color="${shineColor}" stop-opacity="0"/><stop offset=".5" stop-color="${shineColor}" stop-opacity="${shine}"/>` +
    `<stop offset="1" stop-color="${shineColor}" stop-opacity="0"/></linearGradient>`;
  const sweep =
    `<g mask="url(#cells)"><rect class="sweep" x="${LEFT - SWEEP}" y="${GRID_TOP}" width="${SWEEP}" height="${r(gridH)}" fill="url(#shine)"/></g>`;
  const style =
    `.sweep{animation:sweep 7s ease-in-out infinite}` +
    `@keyframes sweep{0%{transform:translateX(0)}55%,100%{transform:translateX(${r(gridW + SWEEP)}px)}}` +
    `@media (prefers-reduced-motion:reduce){.sweep{animation:none}}`;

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
    text(28, 44, `${(gh.totalContributions ?? 0).toLocaleString("en-US")} contributions in the last year`, {
      size: 15,
      weight: 650,
      fill: t.text,
    }) +
    legend +
    months.join("") +
    days +
    cells.join("") +
    sweep +
    statSvg;

  return doc({
    width: W,
    height: H,
    label: `${gh.totalContributions ?? 0} contributions in the last year. Longest streak ${s.longest} days, current streak ${s.current} days.`,
    theme: t,
    body,
    defs,
    style,
  });
}
