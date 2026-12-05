import { describe, expect, test } from "bun:test";
import { plan } from "../src/build";
import { card } from "../src/sections/card";
import { galaxy, labelRoom, placeConstellation } from "../src/sections/galaxy";
import { hero } from "../src/sections/hero";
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

test("without GitHub data the sky section is dropped and the live stat hidden", () => {
  const names = plan(profile, null).assets.map((s) => s.name);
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
  const names = plan(profile, gh).assets.map((s) => s.name);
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

  test("every project is reachable: a catalog pill links to it", () => {
    const pills = blocks.flatMap((b) => (b.kind === "row" ? b.imgs : [])).filter((i) => i.name.startsWith("star-"));
    expect(pills.length).toBe(profile.projects.length);
    for (const i of pills) expect(i.href).toBeTruthy();
  });

  test("each featured card has a drawer with its links", () => {
    const drawers = blocks.filter((b) => b.kind === "details");
    expect(drawers.length).toBe(profile.projects.filter((p) => p.tier === "featured").length);
    for (const d of drawers) if (d.kind === "details") expect(d.body).toContain("<a href=");
  });

  test("every asset referenced by a block is rendered", () => {
    const rendered = new Set(assets.map((a) => a.name));
    const referenced = blocks.flatMap((b) => (b.kind === "image" ? [b.img] : b.kind === "row" ? b.imgs : []));
    for (const i of referenced) expect(rendered.has(i.name)).toBe(true);
  });
});
