import { clampLines, doc, esc, fit, r, starfield, text, wrap } from "../svg";
import type { Theme } from "../theme";
import type { GithubData, Profile } from "../types";

const W = 880;
const H = 312;

export function hero(p: Profile, gh: GithubData | null, t: Theme): string {
  const cx = 742;
  const cy = 112;
  const R = 62;

  const nebula =
    `<ellipse cx="700" cy="90" rx="300" ry="140" fill="url(#neb-a)"/>` +
    `<ellipse cx="180" cy="260" rx="320" ry="120" fill="url(#neb-b)"/>`;

  const status = p.status
    ? `<circle cx="40" cy="44" r="4" fill="${t.ok}" class="pulse"/><circle cx="40" cy="44" r="4" fill="${t.ok}"/>` +
      text(54, 48, p.status.toUpperCase(), { size: 11.5, fill: t.ok, mono: true, spacing: ".12em" })
    : "";

  const name = text(32, 104, fit(p.name, 600, 50), { size: 50, weight: 800, fill: t.text, spacing: "-.03em" });
  const headLines = clampLines(wrap(p.headline, 560, 18), 2);
  const headline = headLines
    .map((line, i) => text(34, 140 + i * 25, line, { size: 18, fill: t.muted }))
    .join("");
  const metaY = 140 + headLines.length * 25 + 4;
  const meta = text(34, metaY, fit(p.meta.join("  ·  ").toUpperCase(), 600, 11, true), {
    size: 11,
    fill: t.faint,
    mono: true,
    spacing: ".08em",
  });

  // Orbit drawn before the avatar so the avatar hides its far side.
  const orbitPath = `M ${cx - 104} ${cy} a 104 30 0 1 0 208 0 a 104 30 0 1 0 -208 0`;
  const orbit =
    `<g transform="rotate(-16 ${cx} ${cy})">` +
    `<path d="${orbitPath}" fill="none" stroke="${t.accent2}" stroke-opacity=".45" stroke-dasharray="2 5"/>` +
    `<circle r="4.5" fill="${t.accent}"><animateMotion dur="16s" repeatCount="indefinite" path="${orbitPath}"/></circle>` +
    `</g>`;
  const halo = `<circle cx="${cx}" cy="${cy}" r="${R + 26}" fill="url(#halo)"/>`;
  const avatar = gh?.avatar
    ? `<image href="${esc(gh.avatar)}" x="${cx - R}" y="${cy - R}" width="${R * 2}" height="${R * 2}" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#planet)"/>` +
      text(cx, cy + 14, initials(p.name), { size: 40, weight: 800, fill: "#fff", anchor: "middle" });
  const ring = `<circle cx="${cx}" cy="${cy}" r="${R + 1}" fill="none" stroke="${t.accent}" stroke-opacity=".7" stroke-width="2"/>`;

  // Stats row.
  const stats = p.stats
    .map((s) => ({ label: s.label, value: typeof s.value === "function" ? s.value(gh) : s.value }))
    .filter((s): s is { label: string; value: string } => Boolean(s.value));
  const top = 224;
  const colW = (W - 64) / Math.max(stats.length, 1);
  const statSvg = stats
    .map((s, i) => {
      const x = 32 + i * colW;
      const sep = i > 0 ? `<line x1="${r(x)}" y1="${top + 6}" x2="${r(x)}" y2="${top + 58}" stroke="${t.edge}"/>` : "";
      const pad = i > 0 ? 20 : 2;
      return (
        sep +
        text(x + pad, top + 34, fit(s.value, colW - pad - 8, 28), { size: 28, weight: 750, fill: t.text, spacing: "-.02em" }) +
        text(x + pad, top + 54, fit(s.label.toUpperCase(), colW - pad - 8, 10.5, true), {
          size: 10.5,
          fill: t.muted,
          mono: true,
          spacing: ".08em",
        })
      );
    })
    .join("");
  const statFrame = `<line x1="32" y1="${top - 8}" x2="${W - 32}" y2="${top - 8}" stroke="${t.edge}"/>`;

  const defs =
    `<radialGradient id="neb-a"><stop offset="0" stop-color="${t.nebulaA}" stop-opacity="${t.mode === "dark" ? 0.45 : 0.5}"/><stop offset="1" stop-color="${t.nebulaA}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="neb-b"><stop offset="0" stop-color="${t.nebulaB}" stop-opacity="${t.mode === "dark" ? 0.35 : 0.45}"/><stop offset="1" stop-color="${t.nebulaB}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="halo"><stop offset=".6" stop-color="${t.accent}" stop-opacity=".22"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="planet" cx=".35" cy=".3"><stop offset="0" stop-color="${t.accent2}"/><stop offset="1" stop-color="${t.nebulaA}"/></radialGradient>` +
    `<clipPath id="av"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>` +
    `<clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>`;

  const label = [p.name, p.headline, p.status, p.meta.join(", "), stats.map((s) => `${s.value} ${s.label}`).join(", ")]
    .filter(Boolean)
    .map((part) => part!.replace(/[.\s]+$/, ""))
    .join(". ");

  return doc({
    width: W,
    height: H,
    label,
    theme: t,
    defs,
    body:
      `<g clip-path="url(#frame)">${nebula}${starfield("hero", W, H, 140, t)}</g>` +
      status +
      name +
      headline +
      meta +
      halo +
      orbit +
      avatar +
      ring +
      statFrame +
      statSvg,
  });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 2)
    .join("");
}
