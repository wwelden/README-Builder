// Everything the README says lives here. Edit this file, then run `bun run build`.
// Seeded from the current wwelden/wwelden README and wwelden.dev (December 2026).

import type { Profile } from "./types";

const gh = (repo: string) => `https://github.com/wwelden/${repo}`;

export const profile: Profile = {
  login: "wwelden",
  name: "William Welden",
  status: "Open to software engineering roles",
  headline: "Software engineer focused on compilers, systems, and building things end to end.",
  meta: ["Atlanta, GA", "B.S. Computer Science, Trinity University '25"],
  links: [
    { label: "Portfolio", url: "https://wwelden.dev" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/wwelden/" },
    { label: "Resume", url: "Welden_Resume.pdf" },
  ],
  stats: [
    { value: "17", label: "projects built" },
    { value: "10", label: "languages used" },
    {
      value: (data) => (data ? data.totalContributions.toLocaleString("en-US") : null),
      label: "contributions this year",
    },
    { value: "Dec '25", label: "Trinity CS grad" },
  ],
  categories: [
    { id: "lang", name: "Languages & compilers" },
    { id: "systems", name: "Systems & games" },
    { id: "agents", name: "MCP & agents" },
    { id: "products", name: "Products" },
  ],
  projects: [
    {
      name: "British",
      category: "lang",
      lang: "Haskell",
      tier: "featured",
      summary: "An esoteric programming language with British-inspired syntax.",
      description:
        "An esoteric programming language with British-inspired syntax. Lexer, parser, evaluator and REPL in Haskell, compiled to WebAssembly so it runs in the browser.",
      stack: ["Haskell", "Alex", "Happy", "WebAssembly"],
      links: [
        { label: "Try it in the browser", url: "https://wwelden.dev/#playground" },
        { label: "Repo", url: gh("British") },
      ],
    },
    {
      name: "ASCII Renderer",
      category: "systems",
      lang: "C",
      tier: "featured",
      summary: "A truecolor terminal renderer in C, built toward running Doom.",
      description: "A truecolor terminal renderer in C, built toward running Doom in a terminal.",
      stack: ["C", "POSIX termios", "ANSI truecolor", "Make"],
      links: [
        { label: "Live demo", url: "https://ascii-renderer-rust.vercel.app/" },
        { label: "Repo", url: gh("Ascii-Renderer") },
      ],
    },
    {
      name: "Artus",
      category: "agents",
      lang: "TypeScript",
      tier: "featured",
      summary: "Collection management SaaS for art collectors, with an MCP server.",
      description:
        "Collection management SaaS for art collectors, with an MCP server so AI assistants can work with a collection directly.",
      stack: ["Next.js", "TypeScript", "Convex", "Clerk", "Stripe", "MCP"],
      links: [{ label: "Live", url: "https://artus.works" }],
    },
    {
      name: "DataTrader",
      category: "products",
      lang: "Go",
      tier: "featured",
      summary: "A stock and options trading journal with P&L and win/loss stats.",
      description:
        "A multi-user stock and options trading journal with P&L and win/loss stats. Server-rendered with zero hand-written JavaScript.",
      stack: ["Go", "HTMX", "Templ", "SQLite"],
      links: [
        { label: "Live app", url: "https://datatrader-production.up.railway.app/login" },
        { label: "Repo", url: gh("DataTrader") },
      ],
    },
    {
      name: "AniConnect",
      category: "agents",
      lang: "TypeScript",
      tier: "featured",
      summary: "A self-hosted MCP server that updates AniList from plain-language show names.",
      description:
        "A self-hosted MCP server that manages an AniList list from plain-language show names: track episodes, rate, search and undo, no IDs needed.",
      stack: ["TypeScript", "Bun", "MCP", "OAuth", "GraphQL"],
      links: [{ label: "Repo", url: gh("AniConnect") }],
    },
    {
      name: "Loop Speed Benchmark",
      category: "systems",
      lang: "Polyglot",
      tier: "featured",
      summary: "The same billion-iteration loop in 20+ languages, timed.",
      description:
        "The same billion-iteration loop in 20+ languages, timed to compare compilers, JITs and interpreters.",
      stack: ["C", "Rust", "Go", "Haskell", "WebAssembly", "Bash"],
      links: [
        { label: "See the results", url: "https://wwelden.dev/bench" },
        { label: "Repo", url: gh("Loop-Speed-Benchmark") },
      ],
    },
    {
      name: "Chefs Vs. Aliens",
      category: "systems",
      lang: "C#",
      tier: "featured",
      summary: "A team-built tower-defense parody in Unity.",
      description: "A team-built tower-defense parody in Unity: chefs defend the kitchen from aliens.",
      stack: ["C#", "Unity"],
      links: [
        { label: "Play it", url: "https://cva-psi.vercel.app/" },
        { label: "Repo", url: "https://github.com/JorgeFLarach/CVA" },
      ],
    },
    {
      name: "TIPC Compiler",
      category: "lang",
      lang: "C++",
      tier: "more",
      summary: "Compiles ILOC to optimized assembly with register allocation and scheduling.",
      stack: ["C++"],
      links: [{ label: "Repo", url: gh("Compilers") }],
    },
    {
      name: "Keystroke",
      category: "lang",
      lang: "TypeScript",
      tier: "more",
      summary: "A Markdown-to-HTML parser written in TypeScript.",
      stack: ["TypeScript"],
      links: [
        { label: "Live", url: "https://keystroke-xi.vercel.app" },
        { label: "Repo", url: gh("Keystroke") },
      ],
    },
    {
      name: "Term Arcade",
      category: "systems",
      lang: "Go",
      tier: "more",
      summary: "Tetris, Wordle and Connect 4 in Go, compiled to WebAssembly.",
      stack: ["Go", "WebAssembly", "xterm.js"],
      links: [
        { label: "Play", url: "https://term-arcade.vercel.app" },
        { label: "Repo", url: gh("Term-Arcade") },
      ],
    },
    {
      name: "JobAppTracker",
      category: "agents",
      lang: "TypeScript",
      tier: "more",
      summary: "A job application tracker with a built-in MCP server.",
      stack: ["Next.js", "MCP", "Drizzle", "Turso"],
      links: [{ label: "Live", url: "https://job-app-tracker-gules.vercel.app" }],
    },
    {
      name: "MyInvoice",
      category: "products",
      lang: "TypeScript",
      tier: "more",
      summary: "Local-first invoicing and time tracking, desktop and web.",
      stack: ["Electron", "Next.js", "SQLite"],
      links: [{ label: "Live", url: "https://myinvoice-delta.vercel.app/" }],
    },
    {
      name: "Commit",
      category: "products",
      lang: "TypeScript",
      tier: "more",
      summary: "A Pomodoro timer that turns focus sessions into XP and streaks.",
      stack: ["Electron", "React", "Clerk", "Neon"],
      links: [{ label: "Live", url: "https://commit-pomodoro.vercel.app" }],
    },
  ],
  skills: [
    {
      group: "Languages",
      colored: true,
      items: ["TypeScript", "Go", "Haskell", "C", "C++", "C#", "Python", "Java", "Scala", "JavaScript"],
    },
    {
      group: "Backend & data",
      items: ["REST APIs", "MCP", "OAuth", "GraphQL", "Webhooks", "SQL", "SQLite", "HTMX"],
    },
    {
      group: "Platforms & tools",
      items: [
        "Git",
        "GitHub Actions",
        "Bash",
        "Bun",
        "Linux",
        "Vercel",
        "Railway",
        "Convex",
        "Clerk",
        "Stripe",
        "Sentry",
        "PostHog",
        "Unity",
        "Google Cloud",
      ],
    },
  ],
  sections: {
    galaxy: "Project galaxy",
    featured: "Featured work",
    more: "Also built",
    sky: "The year in commits",
    skills: "Toolkit",
  },
};
