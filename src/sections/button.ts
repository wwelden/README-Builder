import { doc, fit, text } from "../svg";
import type { Theme } from "../theme";
import type { Link } from "../types";

export const ICONS = ["linkedin", "globe", "resume", "github", "mail", "x"] as const;
export type Icon = (typeof ICONS)[number];

const W = 196;
const H = 48;

/** Pick an icon from the link itself when the profile doesn't name one. */
export function inferIcon(link: Link): Icon {
  const url = link.url.toLowerCase();
  const path = url.replace(/[?#].*$/, "");
  const label = link.label.toLowerCase();
  const host = /^https?:\/\/([^/?#]+)/.exec(url)?.[1] ?? "";
  if (/(^|\.)linkedin\.com$/.test(host)) return "linkedin";
  if (/(^|\.)github\.com$/.test(host)) return "github";
  if (/(^|\.)(x|twitter)\.com$/.test(host)) return "x";
  if (url.startsWith("mailto:") || /\be-?mail\b/.test(label)) return "mail";
  if (path.endsWith(".pdf") || /\b(r[eé]sum[eé]|cv)\b/.test(label)) return "resume";
  return "globe";
}

/** 20px icons drawn around (x, y) as the top-left corner. */
function icon(kind: Icon, x: number, y: number, t: Theme): string {
  const stroke = `fill="none" stroke="${t.text}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case "linkedin":
      return (
        `<rect x="${x}" y="${y}" width="20" height="20" rx="4" fill="#0a66c2"/>` +
        `<rect x="${x + 4}" y="${y + 8}" width="2.6" height="8" fill="#fff"/>` +
        `<circle cx="${x + 5.3}" cy="${y + 5.2}" r="1.6" fill="#fff"/>` +
        `<path d="M${x + 9} ${y + 8}h2.5v1.3c.5-.9 1.5-1.5 2.8-1.5 2 0 3.1 1.2 3.1 3.6V${y + 16}h-2.6v-4.2c0-1.1-.4-1.8-1.4-1.8s-1.7.7-1.7 1.9V${y + 16}H${x + 9}z" fill="#fff"/>`
      );
    case "globe":
      return (
        `<circle cx="${x + 10}" cy="${y + 10}" r="8.5" ${stroke}/>` +
        `<ellipse cx="${x + 10}" cy="${y + 10}" rx="3.8" ry="8.5" ${stroke}/>` +
        `<path d="M${x + 1.8} ${y + 7}h16.4M${x + 1.8} ${y + 13}h16.4" ${stroke}/>`
      );
    case "resume":
      return (
        `<path d="M${x + 4} ${y + 1.5}h8.5l4.5 4.5v12.5H${x + 4}z" ${stroke}/>` +
        `<path d="M${x + 12.5} ${y + 1.5}v4.5h4.5M${x + 7} ${y + 10}h7M${x + 7} ${y + 13.5}h7M${x + 7} ${y + 6.5}h3" ${stroke}/>`
      );
    case "x":
      // The X mark, drawn 18px wide in the text colour so it reads on both themes.
      return `<path transform="translate(${x + 1} ${y + 1}) scale(.75)" fill="${t.text}" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/>`;
    case "mail":
      return `<rect x="${x + 1.5}" y="${y + 4}" width="17" height="12.5" rx="2" ${stroke}/><path d="M${x + 2} ${y + 5}l8 6 8-6" ${stroke}/>`;
    case "github":
      return (
        `<circle cx="${x + 10}" cy="${y + 10}" r="8.5" ${stroke}/>` +
        `<path d="M${x + 7.5} ${y + 17.5}v-2.6c-2.4.5-3-1-3-1M${x + 12.5} ${y + 17.5}v-2.8c0-.8-.3-1.3-.7-1.6 2.2-.3 3.6-1.2 3.6-3.6 0-.9-.3-1.6-.8-2.2.1-.4.3-1.2-.1-2.2 0 0-.7-.2-2.2.8a7.6 7.6 0 0 0-4 0c-1.5-1-2.2-.8-2.2-.8-.4 1-.2 1.8-.1 2.2-.5.6-.8 1.3-.8 2.2 0 2.4 1.4 3.3 3.6 3.6-.3.3-.6.7-.7 1.3" ${stroke}/>`
      );
  }
}

/** A labelled button with an icon, for the profile links under the title card. */
export function button(link: Link & { icon?: Icon }, t: Theme): string {
  const kind = link.icon ?? inferIcon(link);
  if (link.iconOnly) {
    // Same size as the labelled buttons, with the icon centred; the label is only the accessible name.
    const frame = `<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="12" fill="${t.panel}" stroke="${t.edge}" stroke-width="1.5"/>`;
    return doc({ width: W, height: H, label: link.label, theme: t, body: frame + icon(kind, W / 2 - 10, 14, t), frame: false });
  }
  // Stop short of the arrow at the right edge.
  const labelW = W - 54 - 36;
  const body =
    `<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="12" fill="${t.panel}" stroke="${t.edge}" stroke-width="1.5"/>` +
    icon(kind, 22, 14, t) +
    text(54, 30, fit(link.label, labelW, 15), { size: 15, weight: 650, fill: t.text }) +
    text(W - 18, 29, "↗", { size: 12, fill: t.faint, anchor: "end" });
  return doc({ width: W, height: H, label: link.label, theme: t, body, frame: false });
}
