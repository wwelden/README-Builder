import { shortDate, streaks, monthName } from "../stats";
import { doc, fit, glowGradient, r, starfield, text } from "../svg";
import type { Theme } from "../theme";
import type { GithubData } from "../types";

const W = 880;
const PITCH = 14.6;
const LEFT = 64;
const GRID_TOP = 96;

const RADIUS = [0.9, 2.1, 2.9, 3.6, 4.6];

/** The contribution calendar as a night sky: each day a star, brightness by activity. */
export function sky(gh: GithubData, t: Theme): string {
  const weeks = gh.weeks;
  const gridBottom = GRID_TOP + 6 * PITCH;
  const monthsY = gridBottom + 24;
  const statsTop = monthsY + 26;
  const H = statsTop + 78;
  const s = streaks(weeks);

  const stars: string[] = [];
  weeks.forEach((week, wi) => {
    // A partial first week starts mid-column; place days by weekday, not array index.
    for (const day of week) {
      const dow = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const x = LEFT + wi * PITCH;
      const y = GRID_TOP + dow * PITCH;
      const lv = Math.max(0, Math.min(4, day.level));
      if (lv === 0) {
        stars.push(`<circle cx="${r(x)}" cy="${r(y)}" r="${RADIUS[0]}" fill="${t.faint}" opacity=".5"/>`);
        continue;
      }
      const color = lv >= 3 ? t.accent : t.accent2;
      if (lv === 4) stars.push(`<circle cx="${r(x)}" cy="${r(y)}" r="9" fill="url(#sg)"/>`);
      const tw = lv === 4 ? ` class="tw" style="animation-delay:${r((wi * 7 + dow) % 40 / 10)}s"` : "";
      stars.push(
        `<circle cx="${r(x)}" cy="${r(y)}" r="${RADIUS[lv]}" fill="${color}" opacity="${[0, 0.7, 0.85, 0.95, 1][lv]}"${tw}/>`,
      );
    }
  });

  // Month labels where a new month starts.
  const months: string[] = [];
  let lastMonth = "";
  weeks.forEach((week, wi) => {
    const first = week[0];
    if (!first) return;
    const m = first.date.slice(0, 7);
    if (m !== lastMonth) {
      if (lastMonth && wi < weeks.length - 2) {
        months.push(text(LEFT + wi * PITCH - 3, monthsY, monthName(first.date).toUpperCase(), {
          size: 10,
          fill: t.faint,
          mono: true,
          spacing: ".06em",
        }));
      }
      lastMonth = m;
    }
  });

  const dayLabels = [
    [1, "MON"],
    [3, "WED"],
    [5, "FRI"],
  ] as const;
  const days = dayLabels
    .map(([d, l]) => text(32, GRID_TOP + d * PITCH + 3.5, l, { size: 9.5, fill: t.faint, mono: true }))
    .join("");

  const stats = [
    { value: gh.totalContributions.toLocaleString("en-US"), label: "contributions" },
    { value: `${s.longest} days`, label: "longest streak" },
    { value: `${s.current} days`, label: "current streak" },
    {
      value: s.best ? s.best.count.toLocaleString("en-US") : "—",
      label: s.best ? `brightest day · ${shortDate(s.best.date)}` : "brightest day",
    },
  ];
  const colW = (W - 64) / stats.length;
  const statSvg =
    `<line x1="32" y1="${statsTop - 8}" x2="${W - 32}" y2="${statsTop - 8}" stroke="${t.edge}"/>` +
    stats
      .map((st, i) => {
        const x = 32 + i * colW + (i ? 20 : 2);
        return (
          (i ? `<line x1="${r(32 + i * colW)}" y1="${statsTop + 6}" x2="${r(32 + i * colW)}" y2="${statsTop + 54}" stroke="${t.edge}"/>` : "") +
          text(x, statsTop + 32, st.value, { size: 24, weight: 750, fill: t.text, spacing: "-.02em" }) +
          text(x, statsTop + 52, fit(st.label.toUpperCase(), colW - 30, 10.5, true), {
            size: 10.5,
            fill: t.muted,
            mono: true,
            spacing: ".06em",
          })
        );
      })
      .join("");

  const defs =
    glowGradient("sg", t.accent, t.mode === "dark" ? 0.45 : 0.3) +
    `<clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>`;

  const body =
    `<g clip-path="url(#frame)">${starfield("sky", W, H, 60, t)}</g>` +
    text(32, 42, "THE LAST 12 MONTHS, AS A NIGHT SKY", { size: 11.5, fill: t.accent, mono: true, spacing: ".14em" }) +
    text(32, 66, "Every day is a star. The more I committed, the brighter it burns.", { size: 14, fill: t.muted }) +
    days +
    stars.join("") +
    months.join("") +
    statSvg;

  return doc({
    width: W,
    height: H,
    label: `${gh.totalContributions} contributions in the last year. Longest streak ${s.longest} days, current streak ${s.current} days.`,
    theme: t,
    defs,
    body,
  });
}
