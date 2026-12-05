import { FONT_MONO, FONT_SANS, type Theme } from "./theme";

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escape text for SVG/HTML text content and attribute values. */
export function esc(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]!);
}

/**
 * Rough rendered width of a string. SVGs in a README are drawn by the viewer's browser with
 * system fonts, so we can't measure; these per-character factors are close enough for wrapping.
 */
export function textWidth(text: string, size: number, mono = false): number {
  if (mono) return [...text].length * size * 0.6;
  let units = 0;
  for (const ch of text) {
    if (/[iljI.,:;'|!\s]/.test(ch)) units += 0.3;
    else if (/[mwMW@]/.test(ch)) units += 0.86;
    else if (/[A-Z0-9]/.test(ch)) units += 0.66;
    else if (/[⺀-￿]/.test(ch)) units += 1;
    else units += 0.54;
  }
  return units * size;
}

/** Greedy word wrap. Words longer than a line are kept whole rather than split mid-word. */
export function wrap(text: string, maxWidth: number, size: number, mono = false): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, mono) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Keep at most `max` lines, ending the last kept line with an ellipsis if anything was cut. */
export function clampLines(lines: string[], max: number): string[] {
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  kept[max - 1] = `${kept[max - 1]!.replace(/[\s.,;:]+$/, "")}…`;
  return kept;
}

/** Truncate a single line to fit `maxWidth`. */
export function fit(text: string, maxWidth: number, size: number, mono = false): string {
  if (textWidth(text, size, mono) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && textWidth(`${out}…`, size, mono) > maxWidth) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

export interface TextOpts {
  size: number;
  fill: string;
  weight?: number;
  mono?: boolean;
  anchor?: "start" | "middle" | "end";
  spacing?: string;
  opacity?: number;
  cls?: string;
}

export function text(x: number, y: number, content: string, o: TextOpts): string {
  const attrs = [
    `x="${r(x)}"`,
    `y="${r(y)}"`,
    `font-family="${o.mono ? FONT_MONO : FONT_SANS}"`,
    `font-size="${o.size}"`,
    `fill="${o.fill}"`,
    o.weight ? `font-weight="${o.weight}"` : "",
    o.anchor && o.anchor !== "start" ? `text-anchor="${o.anchor}"` : "",
    o.spacing ? `letter-spacing="${o.spacing}"` : "",
    o.opacity !== undefined ? `opacity="${o.opacity}"` : "",
    o.cls ? `class="${o.cls}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `<text ${attrs}>${esc(content)}</text>`;
}

/** Round to 1 decimal so output stays small and diffs stay stable. */
export function r(n: number): string {
  return String(Math.round(n * 10) / 10);
}

/** Seeded PRNG (mulberry32) so starfields don't change on every build and churn git diffs. */
export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Faint background stars; a few of them twinkle. */
export function starfield(seed: string, w: number, h: number, count: number, t: Theme): string {
  const rand = rng(seed);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const size = rand() < 0.08 ? 1.3 : rand() * 0.7 + 0.3;
    const op = t.mode === "dark" ? 0.25 + rand() * 0.55 : 0.12 + rand() * 0.25;
    const twinkle = rand() < 0.12 ? ` class="tw" style="animation-delay:${r(rand() * 4)}s"` : "";
    out.push(`<circle cx="${r(x)}" cy="${r(y)}" r="${r(size)}" fill="${t.star}" opacity="${Math.round(op * 100) / 100}"${twinkle}/>`);
  }
  return out.join("");
}

export const BASE_STYLE = `
.tw{animation:tw 4s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:.15}50%{opacity:.9}}
.pulse{animation:pulse 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes pulse{0%,100%{opacity:.35;transform:scale(1)}50%{opacity:0;transform:scale(2.6)}}
@media (prefers-reduced-motion:reduce){.tw,.pulse{animation:none}}
`;

export interface DocOpts {
  width: number;
  height: number;
  /** Accessible name: what a screen reader announces for the image. */
  label: string;
  theme: Theme;
  body: string;
  style?: string;
  defs?: string;
  /** Draw a rounded panel behind the section. */
  frame?: boolean;
}

export function doc(o: DocOpts): string {
  const frame =
    o.frame === false
      ? ""
      : `<rect x=".5" y=".5" width="${o.width - 1}" height="${o.height - 1}" rx="14" fill="${o.theme.bg}" stroke="${o.theme.edge}"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${o.width}" height="${o.height}" viewBox="0 0 ${o.width} ${o.height}" role="img" aria-label="${esc(o.label)}">`,
    `<title>${esc(o.label)}</title>`,
    `<style>${BASE_STYLE}${o.style ?? ""}</style>`,
    o.defs ? `<defs>${o.defs}</defs>` : "",
    frame,
    o.body,
    `</svg>`,
  ].join("");
}

/** A rounded "pill" chip; returns the markup and its width so callers can lay out rows. */
export function chip(
  x: number,
  y: number,
  label: string,
  t: Theme,
  opts: { dot?: string; size?: number } = {},
): { svg: string; width: number } {
  const size = opts.size ?? 11;
  const padX = 10;
  const dotW = opts.dot ? 12 : 0;
  const width = textWidth(label, size, true) + padX * 2 + dotW;
  const h = size + 11;
  const dot = opts.dot ? `<circle cx="${r(x + padX + 3)}" cy="${r(y + h / 2)}" r="3.5" fill="${opts.dot}"/>` : "";
  const svg =
    `<rect x="${r(x)}" y="${r(y)}" width="${r(width)}" height="${h}" rx="${h / 2}" fill="${t.chip}" stroke="${t.edge}"/>` +
    dot +
    text(x + padX + dotW, y + h / 2 + size * 0.36, label, { size, fill: t.chipText, mono: true });
  return { svg, width };
}

/** Lay chips out left to right, wrapping to new rows inside `maxWidth`. */
export function chipRows(
  x: number,
  y: number,
  labels: { label: string; dot?: string }[],
  maxWidth: number,
  t: Theme,
  gap = 8,
): { svg: string; height: number } {
  let cx = x;
  let cy = y;
  const rowH = 22 + gap;
  const parts: string[] = [];
  for (const item of labels) {
    const probe = chip(0, 0, item.label, t, { dot: item.dot });
    if (cx > x && cx + probe.width > x + maxWidth) {
      cx = x;
      cy += rowH;
    }
    const c = chip(cx, cy, item.label, t, { dot: item.dot });
    parts.push(c.svg);
    cx += c.width + gap;
  }
  return { svg: parts.join(""), height: labels.length ? cy - y + 22 : 0 };
}

/** A glowing star glyph used for projects. */
export function starGlyph(cx: number, cy: number, radius: number, color: string, id: string): string {
  return (
    `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(radius * 3.2)}" fill="url(#${id})"/>` +
    `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(radius)}" fill="${color}"/>` +
    `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(radius * 0.45)}" fill="#fff" opacity=".85"/>`
  );
}

export function glowGradient(id: string, color: string, strength = 0.55): string {
  return `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${strength}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}
