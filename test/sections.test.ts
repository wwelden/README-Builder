import { describe, expect, test } from "bun:test";
import { plan } from "../src/build";
import { button, inferIcon } from "../src/sections/button";
import { contributions } from "../src/sections/contributions";
import { galaxy, labelRoom, placeConstellation } from "../src/sections/galaxy";
import { hero } from "../src/sections/hero";
import { tile } from "../src/sections/more";
import { textWidth } from "../src/svg";
import { themes } from "../src/theme";
import type { Profile, Project } from "../src/types";
import { gh, profile } from "./fixture";

const hostile = `<script>alert("x")</script> & 'friends'`;


const project = (over: Partial<Project> = {}): Project => ({
  name: "Test",
  category: "lang",
  lang: "Go",
  summary: "Summary.",
  stack: ["Go"],
  links: [{ label: "Repo", url: "https://example.com" }],
  tier: "featured",
  ...over,
});

/** Cheap well-formedness check: tags balance and no raw "<" or "&" leaks out of text. */
function wellFormed(svg: string): boolean {
  const stack: string[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = tag.exec(svg))) {
    const between = svg.slice(last, m.index);
    if (/[<]|&(?!amp;|lt;|gt;|quot;|#39;)/.test(between) && !between.includes("@keyframes")) return false;
    last = tag.lastIndex;
    const [, close, name, , self] = m;
    if (self) continue;
    if (close) {
      if (stack.pop() !== name) return false;
    } else stack.push(name!);
  }
  return stack.length === 0;
}

describe("user text is escaped in every section", () => {
  const evil: Profile = {
    ...profile,
    name: hostile,
    headline: hostile,
    status: hostile,
    meta: [hostile],
    projects: profile.projects.map((p) => ({ ...p, name: hostile, summary: hostile, description: hostile, stack: [hostile] })),
    skills: [{ group: hostile, items: [{ name: hostile, url: "https://x.dev/?a=<b>" }] }],
    categories: profile.categories.map((c) => ({ ...c, name: hostile })),
  };
  for (const mode of ["dark", "light"] as const) {
    test(`${mode}: no raw markup leaks`, () => {
      for (const s of plan(evil, gh).assets) {
        const svg = s.render(themes[mode]);
        expect(svg).not.toContain("<script>");
        expect(wellFormed(svg)).toBe(true);
      }
    });
  }
});

test("the real profile renders well-formed SVG in both modes", () => {
  for (const s of plan(profile, gh).assets) {
    for (const mode of ["dark", "light"] as const) expect(wellFormed(s.render(themes[mode]))).toBe(true);
  }
});

test("without GitHub data the contribution graph is dropped and the live stat hidden", () => {
  const names = plan(profile, null).assets.map((s) => s.name);
  expect(names).not.toContain("contributions");
  expect(hero(profile, null, themes.dark)).not.toContain("contributions this year".toUpperCase());
  expect(hero(profile, gh, themes.dark)).toContain("1,234");
});

test("hero falls back to initials when the avatar can't be fetched", () => {
  const svg = hero(profile, { ...gh, avatar: null }, themes.dark);
  expect(svg).not.toContain("<image");
  expect(svg).toContain(">WW<");
});

test("asset names are unique", () => {
  const names = plan(profile, gh).assets.map((s) => s.name);
  expect(new Set(names).size).toBe(names.length);
});

describe("project tiles", () => {
  const height = (svg: string) => Number(/height="(\d+)"/.exec(svg)![1]);

  test("long text is clamped to a fixed height, so tiles in a row line up", () => {
    const long = project({ description: "word ".repeat(80), summary: "word ".repeat(30), stack: Array.from({ length: 20 }, (_, i) => `Tool${i}`) });
    for (const featured of [true, false]) {
      expect(height(tile(long, themes.dark, { featured }))).toBe(height(tile(project(), themes.dark, { featured })));
      expect(tile(long, themes.dark, { featured })).toContain("…");
    }
  });

  test("featured tiles show the category and the longer description", () => {
    const svg = tile(project({ description: "The long one." }), themes.dark, { featured: true, category: { id: "lang", name: "Languages" } });
    expect(svg).toContain("LANGUAGES");
    expect(svg).toContain("The long one.");
  });
});

describe("contribution graph", () => {
  test("draws one cell per day, coloured by level", () => {
    const svg = contributions(gh, themes.dark);
    const days = gh.weeks.flat().length;
    expect(svg.match(/rx="2.5"/g)?.length).toBe(days + 6); // plus five legend swatches and the shimmer mask tile
    expect(svg).toContain("contributions in the last year");
  });

  test("shimmers with a masked sweep instead of ringing days, and respects reduced motion", () => {
    const svg = contributions(gh, themes.dark);
    expect(svg).not.toContain("<circle");
    expect(svg).toContain('<g mask="url(#cells)"><rect class="sweep"');
    expect(svg).toMatch(/prefers-reduced-motion:reduce\)\{\.sweep\{animation:none\}/);
  });

  test("days missing from the current week are cut out of the shimmer", () => {
    const sunday = new Date(Date.UTC(2026, 10, 29)); // a Sunday
    const week = (start: Date, n: number) =>
      Array.from({ length: n }, (_, i) => ({ date: new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10), count: 1, level: 1 }));
    const prev = new Date(sunday.getTime() - 7 * 86_400_000);
    const year = { ...gh, weeks: [week(prev, 7), week(sunday, 3)] }; // the last week runs Sun–Tue
    const mask = /<mask[^>]*>(.*?)<\/mask>/.exec(contributions(year, themes.dark))![1]!;
    const cuts = [...mask.matchAll(/<rect x="([\d.]+)" y="([\d.]+)"[^>]*fill="#000"/g)];
    expect(cuts.length).toBe(4); // Wed–Sat of the last week
    const xs = new Set(cuts.map((c) => Number(c[1])));
    expect(xs.size).toBe(1);
    expect(Number(cuts[0]![2])).toBeGreaterThan(Number(/<mask[^>]*y="([\d.]+)"/.exec(contributions(year, themes.dark))![1]) + 2 * 14);
  });

  test("an empty year renders without NaN", () => {
    const empty = { ...gh, totalContributions: 0, weeks: gh.weeks.map((w) => w.map((d) => ({ ...d, count: 0, level: 0 }))) };
    const svg = contributions(empty, themes.light);
    expect(svg).not.toContain("NaN");
    expect(wellFormed(svg)).toBe(true);
  });
});

describe("link buttons", () => {
  test("icons are inferred from the link", () => {
    expect(inferIcon({ label: "LinkedIn", url: "https://www.linkedin.com/in/x" })).toBe("linkedin");
    expect(inferIcon({ label: "Resume", url: "Welden_Resume.pdf" })).toBe("resume");
    expect(inferIcon({ label: "Portfolio", url: "https://wwelden.dev" })).toBe("globe");
    expect(inferIcon({ label: "Email", url: "mailto:a@b.c" })).toBe("mail");
    expect(inferIcon({ label: "X", url: "https://x.com/WweldenDev" })).toBe("x");
    expect(inferIcon({ label: "Twitter", url: "https://twitter.com/someone" })).toBe("x");
  });

  test("inference matches whole words and ignores query strings", () => {
    expect(inferIcon({ label: "ArcVision", url: "https://arcvision.dev" })).toBe("globe");
    expect(inferIcon({ label: "Download", url: "https://x.dev/me.pdf?v=2" })).toBe("resume");
    expect(inferIcon({ label: "My CV", url: "https://x.dev/cv" })).toBe("resume");
    expect(inferIcon({ label: "Blog", url: "https://notlinkedin.com.evil.dev" })).toBe("globe");
    expect(inferIcon({ label: "Site", url: "https://x.dev" })).toBe("globe");
    expect(inferIcon({ label: "Twitter", url: "https://mobile.twitter.com/someone" })).toBe("x");
  });

  test("an explicit icon wins over inference", () => {
    expect(button({ label: "Site", url: "https://wwelden.dev", icon: "resume" }, themes.dark)).toBe(
      button({ label: "Site", url: "cv.pdf" }, themes.dark),
    );
  });

  test("an icon-only button matches the labelled size, with the label as its accessible name only", () => {
    const svg = button({ label: "X", url: "https://x.com/WweldenDev", iconOnly: true }, themes.dark);
    expect(svg).toContain('width="196" height="48"');
    expect(svg).toContain('aria-label="X"');
    expect(svg).not.toContain("<text");
    expect(svg).not.toContain("↗");
    expect(wellFormed(svg)).toBe(true);
  });

  test("labels are escaped", () => {
    const svg = button({ label: hostile, url: "https://x.dev" }, themes.dark);
    expect(svg).not.toContain("<script>");
    expect(wellFormed(svg)).toBe(true);
  });
});

describe("galaxy layout", () => {
  for (const n of [1, 2, 3, 4, 5, 6]) {
    test(`${n} stars: labels on the same side never overlap`, () => {
      const projects = Array.from({ length: n }, (_, i) => project({ name: `Project number ${i}` }));
      const placed = placeConstellation(projects, 0, 0, `seed-${n}`);
      const room = labelRoom(n);
      for (const side of [true, false]) {
        const row = placed.filter((p) => p.labelBelow === side).sort((a, b) => a.x - b.x);
        for (let i = 1; i < row.length; i++) {
          // Labels are centred and at most `room` wide, so centres `room` apart can't touch.
          expect(row[i]!.x - row[i - 1]!.x).toBeGreaterThanOrEqual(room);
        }
      }
      // Stars alternate high/low so neighbouring labels sit on opposite sides.
      for (let i = 1; i < placed.length; i++) expect(placed[i]!.labelBelow).not.toBe(placed[i - 1]!.labelBelow);
    });
  }

  test("skips empty categories", () => {
    const p: Profile = { ...profile, categories: [...profile.categories, { id: "empty", name: "Nothing here" }] };
    expect(galaxy(p, themes.dark)).not.toContain("NOTHING HERE");
  });

  test("real project names fit their label room", () => {
    for (const c of profile.categories) {
      const names = profile.projects.filter((p) => p.category === c.id).map((p) => p.name);
      for (const name of names) expect(textWidth(name, 12.5)).toBeLessThanOrEqual(labelRoom(names.length));
    }
  });
});

describe("clickable layout", () => {
  const { assets, blocks } = plan(profile, gh);

  test("languages that slug alike get distinct assets", () => {
    const names = assets.map((a) => a.name);
    expect(names).toContain("skill-c");
    expect(names).toContain("skill-csharp");
    expect(names).toContain("skill-cplusplus");
  });

  test("a skill listed twice still gets two assets, not a silent drop", () => {
    const p: Profile = { ...profile, skills: [{ group: "A", items: [{ name: "Go", url: "u" }] }, { group: "B", items: [{ name: "Go", url: "u" }] }] };
    const names = plan(p, gh).assets.map((a) => a.name);
    expect(names).toContain("skill-go");
    expect(names).toContain("skill-go-2");
  });

  test("every project is a linked tile", () => {
    const tiles = blocks
      .flatMap((b) => (b.kind === "row" ? b.imgs : []))
      .filter((i) => i.name.startsWith("project-") || i.name.startsWith("more-"));
    expect(tiles.length).toBe(profile.projects.length);
    for (const i of tiles) expect(i.href).toBeTruthy();
  });

  test("one drawer covers every featured project, with its links", () => {
    const drawers = blocks.filter((b) => b.kind === "details");
    expect(drawers.length).toBe(1);
    const d = drawers[0]!;
    if (d.kind !== "details") throw new Error("not a drawer");
    for (const p of profile.projects.filter((x) => x.tier === "featured")) expect(d.body).toContain(`#### ${p.name}`);
    expect(d.body).toContain("<a href=");
  });

  test("the contribution graph comes right after the title card and link buttons", () => {
    const names = blocks.map((b) => (b.kind === "image" ? b.img.name : b.kind === "row" ? b.imgs[0]!.name : "details"));
    expect(names.slice(0, 3)).toEqual(["hero", "link-portfolio", "contributions"]);
  });

  test("the galaxy is off unless the profile turns it on, and then every star has a linked pill", () => {
    expect(assets.map((a) => a.name)).not.toContain("galaxy");
    const on = plan({ ...profile, showGalaxy: true }, gh);
    expect(on.assets.map((a) => a.name)).toContain("galaxy");
    const stars = on.blocks.flatMap((b) => (b.kind === "row" ? b.imgs : [])).filter((i) => i.name.startsWith("star-"));
    expect(stars.length).toBe(profile.projects.length);
    for (const i of stars) expect(i.href).toBeTruthy();
  });

  test("tiles pair up, and an odd last tile sits alone in a centred row", () => {
    const featured = profile.projects.filter((p) => p.tier === "featured").slice(0, 3);
    const { blocks: b } = plan({ ...profile, projects: featured }, gh);
    const rows = b.filter((x) => x.kind === "row" && x.imgs[0]!.name.startsWith("project-"));
    expect(rows.map((r) => (r.kind === "row" ? [r.imgs.length, r.align ?? "left"] : []))).toEqual([
      [2, "left"],
      [1, "center"],
    ]);
  });

  test("every asset referenced by a block is rendered", () => {
    const rendered = new Set(assets.map((a) => a.name));
    const referenced = blocks.flatMap((b) => (b.kind === "image" ? [b.img] : b.kind === "row" ? b.imgs : []));
    for (const i of referenced) expect(rendered.has(i.name)).toBe(true);
  });
});
