import { doc, r, text, textWidth } from "../svg";
import type { Theme } from "../theme";

const W = 880;
const H = 56;

/** Numbered section heading with a rule running to a small four-point star. */
export function rule(n: number, title: string, t: Theme, note?: string): string {
  const num = String(n).padStart(2, "0");
  const titleX = 44;
  const titleEnd = titleX + textWidth(title, 21) + 18;
  const noteW = note ? textWidth(note.toUpperCase(), 10.5, true) + 18 : 0;
  const lineEnd = W - 22 - noteW;
  const sx = W - 10;
  const sy = 34;
  const star = `<path d="M${sx} ${sy - 7} L${sx + 1.6} ${sy - 1.6} L${sx + 7} ${sy} L${sx + 1.6} ${sy + 1.6} L${sx} ${sy + 7} L${sx - 1.6} ${sy + 1.6} L${sx - 7} ${sy} L${sx - 1.6} ${sy - 1.6} Z" fill="${t.accent}"/>`;
  const body =
    text(2, 39, num, { size: 13, fill: t.accent, mono: true, weight: 600 }) +
    text(titleX, 41, title, { size: 21, weight: 750, fill: t.text, spacing: "-.01em" }) +
    (lineEnd > titleEnd
      ? `<line x1="${r(titleEnd)}" y1="${sy}" x2="${r(lineEnd)}" y2="${sy}" stroke="${t.edge}"/>`
      : "") +
    (note ? text(W - 22, 38, note.toUpperCase(), { size: 10.5, fill: t.faint, mono: true, spacing: ".1em", anchor: "end" }) : "") +
    star;
  return doc({ width: W, height: H, label: title, theme: t, body, frame: false });
}
