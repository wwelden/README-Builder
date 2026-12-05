import { describe, expect, test } from "bun:test";
import { ConfigError, jsonSchema, parseConfig } from "../src/config";
import { buildQuery, parseRepo } from "../src/github";
import { fillStat, prettyName, resolveProfile, resolveProject } from "../src/resolve";
import type { RepoFacts } from "../src/types";
import { config, gh } from "./fixture";

const minimal = `
login: someone
name: Some One
headline: Builds things.
categories: [{ id: tools, name: Tools }]
projects:
  - repo: someone/thing
    category: tools
`;

const facts = (over: Partial<RepoFacts> = {}): RepoFacts => ({
  repo: "someone/thing",
  url: "https://github.com/someone/thing",
  description: "A thing that does stuff.",
  homepage: "https://thing.dev",
  private: false,
  archived: false,
  pushedAt: "2026-12-01T00:00:00Z",
  stars: 3,
  language: "Go",
  languages: ["Go", "HTML", "Shell", "Makefile"],
  topics: ["cli", "hacktoberfest", "wasm"],
  ...over,
});

describe("parseConfig", () => {
  test("accepts a minimal profile and fills defaults", () => {
    const cfg = parseConfig(minimal);
    expect(cfg.projects[0]!.tier).toBe("more");
    expect(cfg.sections.galaxy).toBe("Project galaxy");
    expect(cfg.stats).toEqual([]);
    expect(cfg.galaxy).toBe(false);
  });

  test("accepts mailto links and an explicit button icon", () => {
    const cfg = parseConfig(`${minimal}links: [{ label: Email, url: "mailto:a@b.dev" }, { label: Site, url: "https://x.dev", icon: resume }]`);
    expect(cfg.links[0]!.url).toBe("mailto:a@b.dev");
    expect(cfg.links[1]!.icon).toBe("resume");
    expect(() => parseConfig(`${minimal}links: [{ label: x, url: "https://x.dev", icon: rocket }]`)).toThrow(/icon/);
  });

  test("the example profile is valid", () => {
    expect(config.projects.length).toBeGreaterThan(5);
  });

  const bad: [string, string, RegExp][] = [
    ["unknown category", minimal.replace("category: tools", "category: nope"), /projects\.0\.category: unknown category "nope"/],
    ["malformed repo", minimal.replace("someone/thing", "not a repo"), /owner\/name/],
    ["unknown field (typo)", minimal.replace("category: tools", "category: tools\n    teir: featured"), /teir/],
    ["unknown stat token", `${minimal}stats: [{ value: "{stars}", label: x }]`, /unknown token/],
    ["javascript: URL", `${minimal}links: [{ label: x, url: "javascript:alert(1)" }]`, /http\(s\) or mailto: URL/],
    ["duplicate project", `${minimal}  - repo: Someone/Thing\n    category: tools\n`, /duplicate of projects\[0\]/],
    ["over-long summary", minimal.replace("category: tools", `category: tools\n    summary: ${"x".repeat(200)}`), /summary/],
    ["invalid YAML", "login: [unclosed", /not valid YAML/],
  ];
  for (const [name, source, message] of bad) {
    test(`rejects ${name} with a message naming the field`, () => {
      expect(() => parseConfig(source)).toThrow(ConfigError);
      expect(() => parseConfig(source)).toThrow(message);
    });
  }

  test("JSON Schema exports for editors and the agent", () => {
    const schema = jsonSchema() as any;
    expect(schema.properties.projects.items.properties.tier.enum).toEqual(["featured", "more"]);
  });
});

describe("resolveProject", () => {
  const entry = parseConfig(minimal).projects[0]!;

  test("fills everything from GitHub when the profile gives only repo and category", () => {
    const w: string[] = [];
    const p = resolveProject(entry, facts(), w);
    expect(p).toMatchObject({
      name: "Thing",
      lang: "Go",
      summary: "A thing that does stuff.",
      stack: ["Go", "HTML", "Shell", "cli", "wasm"],
      links: [
        { label: "Live", url: "https://thing.dev" },
        { label: "Repo", url: "https://github.com/someone/thing" },
      ],
    });
    expect(w).toEqual([]);
  });

  test("profile fields win over GitHub", () => {
    const p = resolveProject(
      { ...entry, name: "Custom", lang: "Rust", summary: "Mine.", stack: ["Rust"], links: [{ label: "Docs", url: "https://d" }] },
      facts(),
      [],
    );
    expect(p).toMatchObject({ name: "Custom", lang: "Rust", summary: "Mine.", stack: ["Rust"], links: [{ label: "Docs", url: "https://d" }] });
  });

  test("private repos never get a Repo link visitors can't open", () => {
    const p = resolveProject(entry, facts({ private: true, homepage: null }), []);
    expect(p.links).toEqual([]);
  });

  test("warns instead of failing when nothing can fill a field", () => {
    const w: string[] = [];
    const p = resolveProject(entry, undefined, w);
    expect(p.lang).toBe("Polyglot");
    expect(p.links).toEqual([{ label: "Repo", url: "https://github.com/someone/thing" }]);
    expect(w.join()).toMatch(/no summary/);
  });

  test("long descriptions are cut at a word for the one-line summary", () => {
    const p = resolveProject(entry, facts({ description: "word ".repeat(60) }), []);
    expect(p.summary.length).toBeLessThanOrEqual(111);
    expect(p.summary.endsWith("…")).toBe(true);
  });

  test("prettyName", () => {
    expect(prettyName("Ascii-Renderer")).toBe("Ascii Renderer");
    expect(prettyName("sheet_metal")).toBe("Sheet Metal");
  });
});

describe("stats", () => {
  test("fills tokens from GitHub data", () => {
    expect(fillStat("{contributions}", config, gh)).toBe("1,234");
    expect(fillStat("{publicRepos}+", config, gh)).toBe("25+");
    expect(fillStat("{projects}", config, null)).toBe(String(config.projects.length));
  });
  test("hides a stat whose data is missing", () => {
    expect(fillStat("{contributions}", config, null)).toBeNull();
    expect(fillStat("{followers}", config, { ...gh, followers: null })).toBeNull();
  });
  test("plain values pass through", () => {
    expect(fillStat("Dec '25", config, null)).toBe("Dec '25");
  });
});

describe("GitHub query", () => {
  test("quotes owner and name so odd repo names can't break the query", () => {
    const q = buildQuery(['a"b/c']);
    expect(q).toContain('owner:"a\\"b"');
  });
  test("parseRepo handles a null node (no access)", () => {
    expect(parseRepo(null)).toBeNull();
  });
  test("resolveProfile looks facts up case-insensitively", () => {
    const cfg = parseConfig(minimal.replace("someone/thing", "Someone/Thing"));
    const { profile } = resolveProfile(cfg, { ...gh, repos: { "someone/thing": facts() } });
    expect(profile.projects[0]!.lang).toBe("Go");
  });
});
