import { doc, esc, fit, r, rng, starfield, text } from "../svg";
import type { Theme } from "../theme";
import type { Visitor } from "../types";

const W = 880;
const PER_ROW = 12;
const SLOT = (W - 64) / PER_ROW;
const ROW_H = 84;
const TOP = 96;

/** Visitors as a constellation of avatars, newest first and brightest. */
export function guestbook(visitors: Visitor[], avatars: Record<string, string>, max: number, t: Theme): string {
  const shown = visitors.slice(0, max);
  const rows = Math.max(1, Math.ceil(shown.length / PER_ROW));
  const H = TOP + rows * ROW_H + 18;
  const rand = rng("guestbook");

  // A partial single row is centred rather than crowded to the left.
  const shift = shown.length < PER_ROW ? ((PER_ROW - shown.length) * SLOT) / 2 : 0;
  const placed = shown.map((v, i) => {
    const row = Math.floor(i / PER_ROW);
    const col = i % PER_ROW;
    return {
      v,
      x: 32 + shift + SLOT * col + SLOT / 2 + (rand() - 0.5) * 10,
      y: TOP + row * ROW_H + 22 + (col % 2 ? 14 : -2) + (rand() - 0.5) * 8,
    };
  });

  // One constellation line per row, so the last star of a row doesn't connect across the image.
  const lines = placed.length > 1
    ? `<path d="${placed.map((p, i) => `${i % PER_ROW ? "L" : "M"}${r(p.x)} ${r(p.y)}`).join(" ")}" fill="none" stroke="${t.star}" stroke-opacity=".22" stroke-dasharray="3 4"/>`
    : "";

  const defs: string[] = [`<clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>`];
  const stars = placed
    .map((p, i) => {
      const key = p.v.login.toLowerCase();
      const R = i === 0 ? 15 : 12;
      const id = `a${i}`;
      defs.push(`<clipPath id="${id}"><circle cx="${r(p.x)}" cy="${r(p.y)}" r="${R}"/></clipPath>`);
      const face = avatars[key]
        ? `<image href="${esc(avatars[key]!)}" x="${r(p.x - R)}" y="${r(p.y - R)}" width="${R * 2}" height="${R * 2}" clip-path="url(#${id})"/>`
        : `<circle cx="${r(p.x)}" cy="${r(p.y)}" r="${R}" fill="${t.chip}"/>` +
          text(p.x, p.y + 4.5, p.v.login[0]!.toUpperCase(), { size: 13, weight: 700, fill: t.text, anchor: "middle" });
      const ring = `<circle cx="${r(p.x)}" cy="${r(p.y)}" r="${R + 2.5}" fill="none" stroke="${i === 0 ? t.accent : t.accent2}" stroke-opacity="${i === 0 ? 0.9 : 0.45}" stroke-width="1.5"${i === 0 ? ' class="tw"' : ""}/>`;
      return (
        ring +
        face +
        text(p.x, p.y + R + 17, fit(`@${p.v.login}`, SLOT - 4, 10.5, true), {
          size: 10.5,
          fill: i === 0 ? t.text : t.muted,
          mono: true,
          anchor: "middle",
        })
      );
    })
    .join("");

  const count = visitors.length;
  const kicker = count
    ? `GUESTBOOK · ${count} ${count === 1 ? "VISITOR HAS" : "VISITORS HAVE"} SIGNED THE SKY`
    : "GUESTBOOK · THE SKY IS EMPTY";
  const sub = count ? "Newest first. Leave a star below to join them." : "Be the first: leave a star below and your avatar lands here.";

  const body =
    `<g clip-path="url(#frame)">${starfield("guestbook", W, H, 90, t)}</g>` +
    text(32, 42, kicker, { size: 11.5, fill: t.accent, mono: true, spacing: ".14em" }) +
    text(32, 66, sub, { size: 14, fill: t.muted }) +
    lines +
    stars;

  return doc({
    width: W,
    height: H,
    label: count ? `Guestbook: ${shown.map((v) => v.login).join(", ")}` : "Guestbook: no visitors yet",
    theme: t,
    defs: defs.join(""),
    body,
  });
}
