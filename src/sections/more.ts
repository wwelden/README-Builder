import { clampLines, doc, fit, text, wrap } from "../svg";
import { langColor, type Theme } from "../theme";
import type { Project } from "../types";

const W = 880;
const COL_W = 400;
const CELL_H = 114;
const GAP = 16;

/** Compact two-column grid for smaller projects. */
export function more(projects: Project[], t: Theme): string {
  const rows = Math.ceil(projects.length / 2);
  const H = 24 + rows * CELL_H + (rows - 1) * GAP + 24;

  const cells = projects.map((p, i) => {
    const x = 24 + (i % 2) * (COL_W + GAP + 16);
    const y = 24 + Math.floor(i / 2) * (CELL_H + GAP);
    const color = langColor(p.lang, t);
    const lines = clampLines(wrap(p.summary, COL_W - 36, 13.5), 2);
    const link = p.links[0];
    return (
      `<rect x="${x}" y="${y}" width="${COL_W}" height="${CELL_H}" rx="10" fill="${t.panel}" stroke="${t.edge}"/>` +
      `<circle cx="${x + 22}" cy="${y + 27}" r="4.5" fill="${color}"/>` +
      text(x + 36, y + 32, fit(p.name, COL_W - 150, 16.5), { size: 16.5, weight: 700, fill: t.text }) +
      (link
        ? text(x + COL_W - 18, y + 31, fit(`${link.label} ↗`.toUpperCase(), 110, 10.5, true), {
            size: 10.5,
            fill: t.accent2,
            mono: true,
            spacing: ".06em",
            anchor: "end",
          })
        : "") +
      lines.map((l, j) => text(x + 18, y + 58 + j * 19, l, { size: 13.5, fill: t.muted })).join("") +
      text(x + 18, y + CELL_H - 14, fit(p.stack.join(" · "), COL_W - 36, 10.5, true), {
        size: 10.5,
        fill: t.faint,
        mono: true,
      })
    );
  });

  return doc({
    width: W,
    height: H,
    label: projects.map((p) => `${p.name}: ${p.summary}`).join(" "),
    theme: t,
    body: cells.join(""),
  });
}
