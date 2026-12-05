import { clampLines, doc, fit, text, wrap } from "../svg";
import { langColor, type Theme } from "../theme";
import type { Category, Project } from "../types";

/** Half of the 880 canvas, so two tiles side by side match the full-width sections' scale. */
export const CELL_W = 440;
const INSET = 8;
/** Widest the top-right link label may be; text sharing its row stops short of it. */
const CTA_W = 130;

/**
 * A project tile; the README lays these out two per row, each linked to its project.
 * Featured tiles are taller: a category kicker, a language-coloured edge and three lines of
 * description instead of a two-line summary.
 */
export function tile(p: Project, t: Theme, opts: { featured?: boolean; category?: Category } = {}): string {
  const featured = Boolean(opts.featured);
  const H = featured ? 168 : 132;
  const color = langColor(p.lang, t);
  const x = INSET;
  const y = INSET;
  const w = CELL_W - INSET * 2;
  const h = H - INSET * 2;
  const link = p.links[0];

  const top = featured ? 22 : 0;
  const textSize = 13.5;
  const lines = clampLines(wrap(featured ? (p.description ?? p.summary) : p.summary, w - 36, textSize), featured ? 3 : 2);

  const kicker = featured
    ? text(x + 18, y + 26, fit([opts.category?.name, p.lang].filter(Boolean).join("  ·  ").toUpperCase(), w - 36 - CTA_W - 12, 10, true), {
        size: 10,
        fill: t.accent,
        mono: true,
        spacing: ".1em",
      })
    : "";
  const cta = link
    ? text(x + w - 18, y + (featured ? 26 : 31), fit(`${link.label} ↗`.toUpperCase(), CTA_W, 10.5, true), {
        size: 10.5,
        fill: t.accent2,
        mono: true,
        spacing: ".06em",
        anchor: "end",
      })
    : "";
  const edge = featured
    ? `<path d="M${x + 0.5} ${y + 10}a10 10 0 0 1 10-9.5h0v${h - 1}h0a10 10 0 0 1-10-9.5z" fill="${color}" opacity=".9"/>`
    : "";

  const body =
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="10" fill="${t.panel}" stroke="${t.edge}"/>` +
    edge +
    kicker +
    `<circle cx="${x + 22}" cy="${y + top + 27}" r="4.5" fill="${color}"/>` +
    text(x + 36, y + top + 32, fit(p.name, featured ? w - 60 : w - 36 - CTA_W - 18, 17), { size: 17, weight: 700, fill: t.text }) +
    cta +
    lines.map((l, j) => text(x + 18, y + top + 57 + j * 19, l, { size: textSize, fill: t.muted })).join("") +
    text(x + 18, y + h - 15, fit(p.stack.join(" · "), w - 36, 10.5, true), { size: 10.5, fill: t.faint, mono: true });

  return doc({
    width: CELL_W,
    height: H,
    label: `${p.name}: ${featured ? (p.description ?? p.summary) : p.summary}`,
    theme: t,
    body,
    frame: false,
  });
}
