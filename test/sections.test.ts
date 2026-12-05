import { describe, expect, test } from "bun:test";
import { plan } from "../src/build";
import { profile } from "../src/profile";
import { card } from "../src/sections/card";
import { galaxy, labelRoom, placeConstellation } from "../src/sections/galaxy";
import { hero } from "../src/sections/hero";
import { textWidth } from "../src/svg";
import { themes } from "../src/theme";
import type { GithubData, Profile, Project } from "../src/types";

const hostile = `<script>alert("x")</script> & 'friends'`;

const gh: GithubData = {
  login: "wwelden",
  fetchedAt: "2026-12-04T00:00:00Z",
  avatar: null,
  totalContributions: 1234,
  weeks: [[{ date: "2026-12-01", count: 3, level: 2 }]],
};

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
    skills: [{ group: hostile, items: [hostile] }],
    categories: profile.categories.map((c) => ({ ...c, name: hostile })),
  };
  for (const mode of ["dark", "light"] as const) {
    test(`${mode}: no raw markup leaks`, () => {
      for (const s of plan(evil, gh)) {
        const svg = s.render(themes[mode]);
        expect(svg).not.toContain("<script>");
        expect(wellFormed(svg)).toBe(true);
      }
    });
  }
});

test("the real profile renders well-formed SVG in both modes", () => {
  for (const s of plan(profile, gh)) {
    for (const mode of ["dark", "light"] as const) expect(wellFormed(s.render(themes[mode]))).toBe(true);
  }
});

test("without GitHub data the sky section is dropped and the live stat hidden", () => {
  const names = plan(profile, null).map((s) => s.block.name);
  expect(names).not.toContain("sky");
  expect(hero(profile, null, themes.dark)).not.toContain("contributions this year".toUpperCase());
  expect(hero(profile, gh, themes.dark)).toContain("1,234");
});

test("hero falls back to initials when the avatar can't be fetched", () => {
  const svg = hero(profile, { ...gh, avatar: null }, themes.dark);
  expect(svg).not.toContain("<image");
  expect(svg).toContain(">WW<");
});

test("asset names are unique", () => {
  const names = plan(profile, gh).map((s) => s.block.name);
  expect(new Set(names).size).toBe(names.length);
});

test("card grows for long descriptions instead of overflowing", () => {
  const short = card(project(), 0, undefined, themes.dark);
  const long = card(
    project({ description: "word ".repeat(80), stack: Array.from({ length: 20 }, (_, i) => `Tool${i}`) }),
    0,
    undefined,
    themes.dark,
  );
  const height = (svg: string) => Number(/height="(\d+)"/.exec(svg)![1]);
  expect(height(long)).toBeGreaterThan(height(short));
  expect(long).toContain("…");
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
