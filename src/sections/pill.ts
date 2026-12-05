import { doc, text, textWidth } from "../svg";
import type { Theme } from "../theme";

const H = 30;

/**
 * A small standalone pill image. READMEs can't put several links in one image, so anything that
 * should be individually clickable (a star in the catalog, a skill) is its own pill.
 */
export function pill(
  label: string,
  t: Theme,
  opts: { dot?: string; bright?: boolean; arrow?: boolean; aria?: string } = {},
): string {
  const size = 13;
  const padL = opts.dot ? 26 : 14;
  const arrowW = opts.arrow ? 16 : 0;
  // Bold labels run about 8% wider than the regular-weight estimate.
  const W = Math.ceil(padL + textWidth(label, size) * (opts.bright ? 1.08 : 1) + arrowW + 14);
  const dot = opts.dot
    ? (opts.bright ? `<circle cx="14" cy="${H / 2}" r="7.5" fill="${opts.dot}" opacity=".25"/>` : "") +
      `<circle cx="14" cy="${H / 2}" r="${opts.bright ? 4.2 : 3.4}" fill="${opts.dot}"/>`
    : "";
  const body =
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${(H - 1) / 2}" fill="${t.panel}" stroke="${t.edge}"/>` +
    dot +
    text(padL, H / 2 + size * 0.36, label, { size, fill: opts.bright ? t.text : t.chipText, weight: opts.bright ? 600 : 450 }) +
    (opts.arrow ? text(W - 14, H / 2 + 4, "↗", { size: 11, fill: t.faint, anchor: "end" }) : "");
  return doc({ width: W, height: H, label: opts.aria ?? label, theme: t, body, frame: false });
}

/** A plain uppercase label that sits at the start of a row of pills. */
export function rowLabel(label: string, t: Theme, minWidth = 0): string {
  const size = 10.5;
  const W = Math.max(minWidth, Math.ceil(textWidth(label.toUpperCase(), size, true) + 16));
  return doc({
    width: W,
    height: H,
    label,
    theme: t,
    frame: false,
    body: text(2, H / 2 + 4, label.toUpperCase(), { size, fill: t.muted, mono: true, spacing: ".12em" }),
  });
}
