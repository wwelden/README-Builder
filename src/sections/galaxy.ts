import { chip, doc, fit, glowGradient, r, rng, starGlyph, starfield, text } from "../svg";
import { langColor, type Theme } from "../theme";
import type { Profile, Project } from "../types";

const W = 880;
const TOP = 96;
const REGION_W = 400;
const REGION_H = 172;

interface Placed {
  project: Project;
  x: number;
  y: number;
  labelBelow: boolean;
}

/**
 * Spread a constellation's stars across its region in a zigzag. High stars get their label
 * above and low stars below, so neighbouring labels never share a baseline.
 */
export function placeConstellation(projects: Project[], x0: number, y0: number, seed: string): Placed[] {
  const rand = rng(seed);
  const n = projects.length;
  const left = x0 + 64;
  const span = REGION_W - 128;
  const startHigh = rand() < 0.5;
  return projects.map((project, j) => {
    const x = n === 1 ? x0 + REGION_W / 2 : left + (j * span) / (n - 1) + (rand() - 0.5) * 10;
    const high = (j % 2 === 0) === startHigh;
    const y = y0 + 94 + (high ? -22 : 22) + (rand() - 0.5) * 12;
    return { project, x, y, labelBelow: !high };
  });
}

/** Widest a label may be before it could reach the next label on the same side. */
export function labelRoom(count: number): number {
  if (count <= 2) return 170;
  const spacing = (REGION_W - 128) / (count - 1);
  return Math.min(170, spacing * 2 - 12);
}

export function galaxy(p: Profile, t: Theme): string {
  const groups = p.categories
    .map((c) => ({ category: c, projects: p.projects.filter((pr) => pr.category === c.id) }))
    .filter((g) => g.projects.length > 0);
  const rows = Math.ceil(groups.length / 2);
  const legendY = TOP + rows * REGION_H + 6;
  const H = legendY + 52;

  const langs = [...new Set(p.projects.map((pr) => pr.lang))];
  const defs =
    langs.map((l, i) => glowGradient(`g${i}`, langColor(l, t), t.mode === "dark" ? 0.6 : 0.35)).join("") +
    `<radialGradient id="band"><stop offset="0" stop-color="${t.nebulaA}" stop-opacity="${t.mode === "dark" ? 0.4 : 0.45}"/><stop offset=".6" stop-color="${t.nebulaB}" stop-opacity="${t.mode === "dark" ? 0.15 : 0.2}"/><stop offset="1" stop-color="${t.nebulaB}" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>`;
  const glowId = (lang: string) => `g${langs.indexOf(lang)}`;

  const parts: string[] = [];
  parts.push(
    `<g clip-path="url(#frame)"><ellipse cx="${W / 2}" cy="${H / 2}" rx="${W * 0.62}" ry="${H * 0.3}" transform="rotate(-12 ${W / 2} ${H / 2})" fill="url(#band)"/>${starfield("galaxy", W, H, 220, t)}</g>`,
  );

  const total = p.projects.length;
  parts.push(
    text(32, 44, `${total} STARS · ${groups.length} CONSTELLATIONS`, {
      size: 11.5,
      fill: t.accent,
      mono: true,
      spacing: ".14em",
    }),
    text(32, 68, "Each star is a project, coloured by its main language. The bright ones are featured below.", {
      size: 14,
      fill: t.muted,
    }),
  );

  groups.forEach((g, i) => {
    const x0 = 32 + (i % 2) * (REGION_W + 16);
    const y0 = TOP + Math.floor(i / 2) * REGION_H;
    const placed = placeConstellation(g.projects, x0, y0, g.category.id);
    const room = labelRoom(placed.length);

    parts.push(
      text(x0 + 8, y0 + 18, g.category.name.toUpperCase(), { size: 10.5, fill: t.muted, mono: true, spacing: ".14em" }),
    );
    // Constellation lines.
    if (placed.length > 1) {
      const d = placed.map((s, j) => `${j ? "L" : "M"}${r(s.x)} ${r(s.y)}`).join(" ");
      parts.push(
        `<path d="${d}" fill="none" stroke="${t.star}" stroke-opacity="${t.mode === "dark" ? 0.28 : 0.3}" stroke-width="1" stroke-dasharray="3 4"/>`,
      );
    }
    for (const s of placed) {
      const featured = s.project.tier === "featured";
      const color = langColor(s.project.lang, t);
      parts.push(starGlyph(s.x, s.y, featured ? 5.5 : 3.4, color, glowId(s.project.lang)));
      if (featured) {
        parts.push(
          `<circle cx="${r(s.x)}" cy="${r(s.y)}" r="11" fill="none" stroke="${color}" stroke-opacity=".5" class="tw" style="animation-delay:${r((s.x % 7) / 2)}s"/>`,
        );
      }
      const ly = s.labelBelow ? s.y + 28 : s.y - 18;
      parts.push(
        text(s.x, ly, fit(s.project.name, room, 12.5), {
          size: 12.5,
          weight: featured ? 650 : 450,
          fill: featured ? t.text : t.muted,
          anchor: "middle",
        }),
      );
    }
  });

  // Legend.
  let lx = 32;
  for (const lang of langs) {
    const c = chip(lx, legendY, lang, t, { dot: langColor(lang, t) });
    if (lx + c.width > W - 32) break;
    parts.push(c.svg);
    lx += c.width + 8;
  }

  const label = `Project galaxy: ${groups
    .map((g) => `${g.category.name}: ${g.projects.map((pr) => pr.name).join(", ")}`)
    .join(". ")}.`;

  return doc({ width: W, height: H, label, theme: t, defs, body: parts.join("") });
}
