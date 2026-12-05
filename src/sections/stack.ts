import { chipRows, doc, text } from "../svg";
import { langColor, type Theme } from "../theme";
import type { Profile } from "../types";

const W = 880;
const LABEL_W = 180;

export function stack(p: Profile, t: Theme): string {
  const parts: string[] = [];
  let y = 28;
  p.skills.forEach((g, i) => {
    if (i > 0) {
      parts.push(`<line x1="32" y1="${y - 14}" x2="${W - 32}" y2="${y - 14}" stroke="${t.edge}"/>`);
    }
    parts.push(text(32, y + 15, g.group.toUpperCase(), { size: 10.5, fill: t.muted, mono: true, spacing: ".12em" }));
    const rows = chipRows(
      32 + LABEL_W,
      y,
      g.items.map((label) => ({ label, dot: g.colored ? langColor(label, t) : undefined })),
      W - 64 - LABEL_W,
      t,
    );
    parts.push(rows.svg);
    y += rows.height + 30;
  });
  const H = y - 2;
  return doc({
    width: W,
    height: H,
    label: p.skills.map((g) => `${g.group}: ${g.items.join(", ")}`).join(". "),
    theme: t,
    body: parts.join(""),
  });
}
