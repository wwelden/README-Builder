import { chipRows, clampLines, doc, fit, starfield, text, wrap } from "../svg";
import { langColor, type Theme } from "../theme";
import type { Category, Project } from "../types";

const W = 880;
const TEXT_W = 560;

/** Full-width card for a featured project. The README wraps it in a link to `links[0]`. */
export function card(p: Project, index: number, category: Category | undefined, t: Theme): string {
  const color = langColor(p.lang, t);
  const kicker = [String(index + 1).padStart(2, "0"), category?.name, p.lang].filter(Boolean).join("  ·  ").toUpperCase();

  const desc = clampLines(wrap(p.description ?? p.summary, TEXT_W, 15.5), 3);
  const descTop = 112;
  const chipsTop = descTop + (desc.length - 1) * 23 + 22;
  const chips = chipRows(34, chipsTop, p.stack.map((s) => ({ label: s })), TEXT_W, t);
  const H = Math.max(196, chipsTop + chips.height + 30);

  // Planet on the right, in the project's language colour.
  const px = 752;
  const py = 84;
  const planet =
    `<circle cx="${px}" cy="${py}" r="70" fill="url(#glow)"/>` +
    `<circle cx="${px}" cy="${py}" r="30" fill="url(#body)"/>` +
    `<ellipse cx="${px}" cy="${py}" rx="54" ry="11" fill="none" stroke="${color}" stroke-opacity=".75" stroke-width="2" transform="rotate(-18 ${px} ${py})"/>` +
    // Redraw the planet's upper half over the ring so the ring passes behind it.
    `<path d="M ${px - 30} ${py} A 30 30 0 0 1 ${px + 30} ${py} Z" fill="url(#body)" transform="rotate(-18 ${px} ${py})"/>`;

  const cta = p.links[0]
    ? text(W - 32, H - 28, fit(`${p.links[0].label} ↗`.toUpperCase(), 240, 11.5, true), {
        size: 11.5,
        fill: t.accent2,
        mono: true,
        spacing: ".08em",
        anchor: "end",
      })
    : "";

  const defs =
    `<radialGradient id="glow"><stop offset="0" stop-color="${color}" stop-opacity="${t.mode === "dark" ? 0.35 : 0.22}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="body" gradientUnits="userSpaceOnUse" cx="${px - 10}" cy="${py - 10}" r="42"><stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset=".25" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".55"/></radialGradient>` +
    `<clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>` +
    `<linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="${t.bg}" stop-opacity="1"/><stop offset=".55" stop-color="${t.bg}" stop-opacity="0"/></linearGradient>`;

  const body =
    `<g clip-path="url(#frame)">${starfield(`card-${p.name}`, W, H, 70, t)}<rect width="${W}" height="${H}" fill="url(#fade)"/>` +
    `<rect x="0" y="0" width="4" height="${H}" fill="${color}"/></g>` +
    planet +
    text(34, 42, kicker, { size: 11, fill: t.accent, mono: true, spacing: ".14em" }) +
    text(32, 82, fit(p.name, TEXT_W, 32), { size: 32, weight: 800, fill: t.text, spacing: "-.025em" }) +
    desc.map((line, i) => text(34, descTop + i * 23, line, { size: 15.5, fill: t.muted })).join("") +
    chips.svg +
    cta;

  return doc({
    width: W,
    height: H,
    label: `${p.name}: ${p.description ?? p.summary} Built with ${p.stack.join(", ")}.`,
    theme: t,
    defs,
    body,
  });
}
