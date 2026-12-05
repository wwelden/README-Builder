import { clampLines, doc, fit, text, wrap } from "../svg";
import { langColor, type Theme } from "../theme";
import type { Project } from "../types";

/** Half of the 880 canvas, so two cells side by side match the full-width sections' scale. */
export const CELL_W = 440;
const CELL_H = 132;
const INSET = 8;

/** One compact project tile. The README lays these out two per row, each linked to its project. */
export function moreCell(p: Project, t: Theme): string {
  const color = langColor(p.lang, t);
  const x = INSET;
  const y = INSET;
  const w = CELL_W - INSET * 2;
  const h = CELL_H - INSET * 2;
  const lines = clampLines(wrap(p.summary, w - 36, 13.5), 2);
  const link = p.links[0];
  const body =
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="10" fill="${t.panel}" stroke="${t.edge}"/>` +
    `<circle cx="${x + 22}" cy="${y + 27}" r="4.5" fill="${color}"/>` +
    text(x + 36, y + 32, fit(p.name, w - 160, 16.5), { size: 16.5, weight: 700, fill: t.text }) +
    (link
      ? text(x + w - 18, y + 31, fit(`${link.label} ↗`.toUpperCase(), 120, 10.5, true), {
          size: 10.5,
          fill: t.accent2,
          mono: true,
          spacing: ".06em",
          anchor: "end",
        })
      : "") +
    lines.map((l, j) => text(x + 18, y + 58 + j * 19, l, { size: 13.5, fill: t.muted })).join("") +
    text(x + 18, y + h - 15, fit(p.stack.join(" · "), w - 36, 10.5, true), { size: 10.5, fill: t.faint, mono: true });

  return doc({
    width: CELL_W,
    height: CELL_H,
    label: `${p.name}: ${p.summary}`,
    theme: t,
    body,
    frame: false,
  });
}
