import { expect, test } from "bun:test";
import { summarize } from "../src/activity";
import { parseConfig } from "../src/config";

const cfg = parseConfig(`
login: me
name: Me
headline: Hi.
categories: [{ id: a, name: A }]
projects:
  - { repo: me/listed, category: a, tier: featured }
  - { repo: me/old, category: a }
  - { repo: me/gone, category: a }
  - { repo: friend/collab, category: a }
`);

const repo = (name: string, over: Record<string, unknown> = {}) => ({
  full_name: name,
  description: null,
  homepage: "",
  language: "Go",
  topics: [],
  created_at: "2025-01-01T00:00:00Z",
  pushed_at: "2025-01-01T00:00:00Z",
  stargazers_count: 0,
  fork: false,
  archived: false,
  ...over,
});

test("reports recent repos, marks the listed ones, and flags archived and missing entries", () => {
  const report = summarize(
    cfg,
    [
      repo("me/new-thing", { created_at: "2026-11-20T00:00:00Z", pushed_at: "2026-11-25T00:00:00Z", homepage: "https://x.dev" }),
      repo("me/listed", { pushed_at: "2026-11-28T00:00:00Z" }),
      repo("me/old", { archived: true }),
      repo("me/me", { pushed_at: "2026-12-01T00:00:00Z" }),
      repo("me/quiet"),
      repo("me/empty", { created_at: "2026-11-30T00:00:00Z", pushed_at: null }),
    ],
    new Date("2026-12-04T00:00:00Z"),
    30,
  );
  expect(report.active.map((r) => r.repo)).toEqual(["me/empty", "me/listed", "me/new-thing"]);
  expect(report.active[0]!.pushedAt).toBe("2026-11-30T00:00:00Z");
  report.active.shift();
  expect(report.active[0]!.inProfile).toEqual({ tier: "featured", category: "a" });
  expect(report.active[1]!.inProfile).toBeNull();
  expect(report.active[1]!.homepage).toBe("https://x.dev");
  expect(report.archived).toEqual(["me/old"]);
  // Someone else's repo isn't expected among my repos, so it isn't reported.
  expect(report.notPublic).toEqual(["me/gone"]);
});

test("an organization's .github profile repo isn't reported as recent work", () => {
  const report = summarize(
    cfg,
    [repo("me/.github", { pushed_at: "2026-12-01T00:00:00Z" }), repo("me/listed", { pushed_at: "2026-11-28T00:00:00Z" })],
    new Date("2026-12-04T00:00:00Z"),
    30,
  );
  expect(report.active.map((r) => r.repo)).toEqual(["me/listed"]);
});
