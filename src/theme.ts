export type Mode = "dark" | "light";

export interface Theme {
  mode: Mode;
  /** Section background. */
  bg: string;
  /** Raised panel (cards, stat blocks). */
  panel: string;
  edge: string;
  text: string;
  muted: string;
  faint: string;
  /** Warm star colour: kickers, highlights. */
  accent: string;
  /** Cool colour: links, orbit lines. */
  accent2: string;
  ok: string;
  /** Background star / nebula tint. */
  star: string;
  nebulaA: string;
  nebulaB: string;
  chip: string;
  chipText: string;
}

export const themes: Record<Mode, Theme> = {
  dark: {
    mode: "dark",
    bg: "#070b16",
    panel: "#0d1426",
    edge: "#1d2944",
    text: "#eef2fb",
    muted: "#9aa4bc",
    faint: "#55627f",
    accent: "#f5c76b",
    accent2: "#7dd8f0",
    ok: "#4ade80",
    star: "#dfe8ff",
    nebulaA: "#3b2a8a",
    nebulaB: "#0f5c7a",
    chip: "#131d35",
    chipText: "#c7d0e4",
  },
  light: {
    mode: "light",
    bg: "#f8f6f0",
    panel: "#ffffff",
    edge: "#e4dfd2",
    text: "#131a2a",
    muted: "#566076",
    faint: "#a3aab8",
    accent: "#a8640f",
    accent2: "#0b6f8c",
    ok: "#15803d",
    star: "#2a3550",
    nebulaA: "#c9c2f0",
    nebulaB: "#b9e3ee",
    chip: "#f0ede4",
    chipText: "#3a4458",
  },
};

export const FONT_SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI','Helvetica Neue',Arial,sans-serif";
export const FONT_MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace";

/** Language colours, adjusted from GitHub linguist so each reads on both backgrounds. */
const LANG: Record<string, { dark: string; light: string }> = {
  TypeScript: { dark: "#5b9cf0", light: "#2a6bc4" },
  JavaScript: { dark: "#f1e05a", light: "#a8960c" },
  Haskell: { dark: "#a48ce8", light: "#5e5086" },
  C: { dark: "#a9b8cc", light: "#55606f" },
  "C++": { dark: "#f7709a", light: "#c62f62" },
  "C#": { dark: "#5fd068", light: "#178600" },
  Go: { dark: "#3fd0ef", light: "#007d9c" },
  Python: { dark: "#6fa3db", light: "#3572a5" },
  Rust: { dark: "#e8b48c", light: "#a0603a" },
  Scala: { dark: "#ec5f73", light: "#c22d40" },
  Java: { dark: "#e3a050", light: "#b07219" },
  Polyglot: { dark: "#f5c76b", light: "#a8640f" },
};

export function langColor(lang: string, theme: Theme): string {
  return LANG[lang]?.[theme.mode] ?? theme.accent;
}
