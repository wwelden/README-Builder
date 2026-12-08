import { afterEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../src/build";
import { loadGithub, parseCalendar } from "../src/github";
import { renderReadme } from "../src/readme";

describe("renderReadme", () => {
  const md = renderReadme(
    [
      { kind: "image", img: { name: "hero", alt: `Me "quoted" <b>`, width: "100%" }, links: [{ label: "A & B", url: "https://x.dev/?a=1&b=2" }] },
      { kind: "image", img: { name: "card", alt: "Card", href: "https://example.com" } },
      { kind: "row", imgs: [{ name: "p1", alt: "One", href: "https://1" }, { name: "p2", alt: "Two" }] },
      { kind: "details", summary: "More about <Thing>", body: "**Stack:** Go" },
    ],
    { assetBase: "https://raw.example/assets/", versions: { "hero-dark.svg": "abc123" }, footer: "foot" },
  );

  test("uses a picture with light and dark sources", () => {
    expect(md).toContain(`<source media="(prefers-color-scheme: light)" srcset="https://raw.example/assets/hero-light.svg" />`);
    expect(md).toContain(`width="100%"`);
    // Hashed assets get a new path per version: raw.githubusercontent.com ignores query strings.
    expect(md).toContain(`src="https://raw.example/assets/hero-dark.abc123.svg"`);
    expect(md).not.toContain("?v=");
  });
  test("escapes alt text and link text and URLs", () => {
    expect(md).toContain(`alt="Me &quot;quoted&quot; &lt;b&gt;"`);
    expect(md).toContain(`<a href="https://x.dev/?a=1&amp;b=2">A &amp; B</a>`);
  });
  test("wraps linked images in an anchor", () => {
    expect(md).toContain(`<a href="https://example.com"><picture>`);
  });
  test("rows link each image separately; unlinked images stay bare", () => {
    expect(md).toContain(`<a href="https://1"><picture>`);
    expect(md).toMatch(/<p align="left">[\s\S]*p2-dark\.svg[\s\S]*<\/p>/);
    expect(md).not.toContain(`<a href="undefined"`);
  });
  test("details summaries are escaped and the body is left as Markdown", () => {
    expect(md).toContain("<details><summary>More about &lt;Thing&gt;</summary>");
    expect(md).toContain("**Stack:** Go");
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
        repositoryOwner: {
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
    expect(() => parseCalendar({ data: { repositoryOwner: null } })).toThrow();
  });

  test("offline with no cache yields no data instead of failing", async () => {
    dir = await mkdtemp(join(tmpdir(), "rb-"));
    const res = await loadGithub("someone", { offline: true, cachePath: join(dir, "github.json") });
    expect(res).toEqual({ data: null, source: "none", warnings: [] });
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

describe("build output", () => {
  const built = async (out: string) => {
    await build({
      configPath: "examples/wwelden/profile.yaml",
      cachePath: "examples/wwelden/data/github.json",
      outDir: out,
      offline: true,
      assetBase: "assets/",
      log: () => {},
    });
    const md = await Bun.file(join(out, "README.md")).text();
    return { md, referenced: [...md.matchAll(/(?:src|srcset)="assets\/([^"]+)"/g)].map((m) => m[1]!) };
  };

  test("every image the README references exists under its hashed name", async () => {
    const out = await mkdtemp(join(tmpdir(), "readme-build-"));
    try {
      const { referenced } = await built(out);
      const files = new Set(await readdir(join(out, "assets")));
      expect(referenced.length).toBeGreaterThan(10);
      for (const f of referenced) {
        expect(f).toMatch(/-(dark|light)\.[0-9a-f]{8}\.svg$/);
        expect(files.has(f)).toBe(true);
      }
      expect(files.size).toBe(new Set(referenced).size);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });

  test("the previous README's images survive one rebuild; older ones are cleared", async () => {
    const out = await mkdtemp(join(tmpdir(), "readme-build-"));
    try {
      await mkdir(join(out, "assets"), { recursive: true });
      // An image from two builds ago, and a README one build ago pointing at its own image.
      await writeFile(join(out, "assets", "hero-dark.00000000.svg"), "<svg/>");
      await writeFile(join(out, "assets", "hero-dark.11111111.svg"), "<svg/>");
      await writeFile(join(out, "assets", "hero-light.svg"), "<svg/>");
      // Absolute URLs and the older ?v= form both count as references.
      await writeFile(
        join(out, "README.md"),
        `<img src="https://raw.example/assets/hero-dark.11111111.svg"><source srcset="https://raw.example/assets/hero-light.svg?v=abc">`,
      );
      await built(out);
      const files = new Set(await readdir(join(out, "assets")));
      expect(files.has("hero-dark.11111111.svg")).toBe(true);
      expect(files.has("hero-light.svg")).toBe(true);
      expect(files.has("hero-dark.00000000.svg")).toBe(false);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });
});
