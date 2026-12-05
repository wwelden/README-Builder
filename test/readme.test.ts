import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadGithub, parseCalendar } from "../src/github";
import { renderReadme } from "../src/readme";

describe("renderReadme", () => {
  const md = renderReadme(
    [
      { name: "hero", alt: `Me "quoted" <b>`, links: [{ label: "A & B", url: "https://x.dev/?a=1&b=2" }] },
      { name: "card", alt: "Card", href: "https://example.com" },
    ],
    { assetBase: "https://raw.example/assets/", versions: { "hero-dark.svg": "abc123" }, footer: "foot" },
  );

  test("uses a picture with light and dark sources", () => {
    expect(md).toContain(`<source media="(prefers-color-scheme: light)" srcset="https://raw.example/assets/hero-light.svg" />`);
    expect(md).toContain(`src="https://raw.example/assets/hero-dark.svg?v=abc123"`);
  });
  test("escapes alt text and link text and URLs", () => {
    expect(md).toContain(`alt="Me &quot;quoted&quot; &lt;b&gt;"`);
    expect(md).toContain(`<a href="https://x.dev/?a=1&amp;b=2">A &amp; B</a>`);
  });
  test("wraps linked images in an anchor", () => {
    expect(md).toContain(`<a href="https://example.com"><picture>`);
  });
});

describe("GitHub data", () => {
  let dir = "";
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  test("parseCalendar maps levels and rejects missing data", () => {
    const parsed = parseCalendar({
      data: {
        user: {
          contributionsCollection: {
            contributionCalendar: {
              totalContributions: 5,
              weeks: [{ contributionDays: [{ date: "2026-12-01", contributionCount: 5, contributionLevel: "FOURTH_QUARTILE" }] }],
            },
          },
        },
      },
    });
    expect(parsed).toEqual({ total: 5, weeks: [[{ date: "2026-12-01", count: 5, level: 4 }]] });
    expect(() => parseCalendar({ data: { user: null } })).toThrow();
  });

  test("offline with no cache yields no data instead of failing", async () => {
    dir = await mkdtemp(join(tmpdir(), "rb-"));
    const res = await loadGithub("someone", { offline: true, cachePath: join(dir, "github.json") });
    expect(res).toEqual({ data: null, source: "none", warning: undefined });
  });

  test("offline uses the cache, but only for the same login", async () => {
    dir = await mkdtemp(join(tmpdir(), "rb-"));
    const cachePath = join(dir, "github.json");
    await Bun.write(cachePath, JSON.stringify({ login: "wwelden", fetchedAt: "x", avatar: null, totalContributions: 9, weeks: [] }));
    expect((await loadGithub("wwelden", { offline: true, cachePath })).source).toBe("cache");
    expect((await loadGithub("other", { offline: true, cachePath })).source).toBe("none");
  });

  test("a corrupt cache is ignored", async () => {
    dir = await mkdtemp(join(tmpdir(), "rb-"));
    const cachePath = join(dir, "github.json");
    await Bun.write(cachePath, "{not json");
    expect((await loadGithub("wwelden", { offline: true, cachePath })).data).toBeNull();
  });
});
