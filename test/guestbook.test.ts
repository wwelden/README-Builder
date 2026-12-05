import { afterEach, describe, expect, mock, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addVisitors, isSigning, isValidLogin, readVisitors, signUrl, syncGuestbook } from "../src/guestbook";
import { guestbook } from "../src/sections/guestbook";
import { themes } from "../src/theme";

describe("rules", () => {
  test("signing titles", () => {
    for (const t of ["✦ star", "⭐ Star", "star", "  STAR: hello", "* star"]) expect(isSigning(t)).toBe(true);
    for (const t of ["starship idea", "bug: star broken", "", null]) expect(isSigning(t)).toBe(false);
  });

  test("logins", () => {
    for (const l of ["wwelden", "a", "some-one", "A1-b2"]) expect(isValidLogin(l)).toBe(true);
    for (const l of ["-bad", "bad-", "has space", "<script>", "x".repeat(40), 5, undefined]) expect(isValidLogin(l)).toBe(false);
  });

  test("one star per login, newest first, re-signing moves you up", () => {
    const v = addVisitors(
      [
        { login: "alice", at: "2026-01-01T00:00:00Z" },
        { login: "bob", at: "2026-01-02T00:00:00Z" },
      ],
      [
        { login: "Alice", at: "2026-02-01T00:00:00Z" },
        { login: "<evil>", at: "2026-03-01T00:00:00Z" },
      ],
    );
    expect(v).toEqual([
      { login: "Alice", at: "2026-02-01T00:00:00Z" },
      { login: "bob", at: "2026-01-02T00:00:00Z" },
    ]);
  });

  test("sign link is a prefilled new-issue URL", () => {
    expect(signUrl("wwelden/wwelden")).toStartWith("https://github.com/wwelden/wwelden/issues/new?title=%E2%9C%A6%20star&body=");
  });
});

describe("syncGuestbook", () => {
  let dir = "";
  const realFetch = globalThis.fetch;
  afterEach(async () => {
    globalThis.fetch = realFetch;
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  test("sweeps every open signing issue, skips bots, PRs and the owner, and closes them", async () => {
    dir = await mkdtemp(join(tmpdir(), "gb-"));
    const visitorsPath = join(dir, "visitors.json");
    await Bun.write(visitorsPath, JSON.stringify([{ login: "old", at: "2025-01-01T00:00:00Z" }]));

    const calls: { method: string; path: string; body?: any }[] = [];
    globalThis.fetch = mock(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url).replace("https://api.github.com", "");
      calls.push({ method: init?.method ?? "GET", path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (path.startsWith("/repos/me/me/issues?")) {
        return Response.json([
          { number: 1, title: "✦ star", created_at: "2026-12-01T00:00:00Z", user: { login: "alice", type: "User" } },
          { number: 2, title: "star", created_at: "2026-12-02T00:00:00Z", user: { login: "dependabot", type: "Bot" } },
          { number: 3, title: "bug report", created_at: "2026-12-02T00:00:00Z", user: { login: "carol", type: "User" } },
          { number: 4, title: "star", created_at: "2026-12-02T00:00:00Z", user: { login: "dave", type: "User" }, pull_request: {} },
          { number: 5, title: "⭐ star", created_at: "2026-12-03T00:00:00Z", user: { login: "me", type: "User" } },
        ]);
      }
      return Response.json({});
    }) as unknown as typeof fetch;

    const { added } = await syncGuestbook({ repo: "me/me", owner: "me", token: "t", visitorsPath, log: () => {} });
    expect(added).toEqual(["alice"]);
    expect((await readVisitors(visitorsPath)).map((v) => v.login)).toEqual(["alice", "old"]);

    const closed = calls.filter((c) => c.method === "PATCH").map((c) => c.path);
    expect(closed).toEqual(["/repos/me/me/issues/1", "/repos/me/me/issues/2", "/repos/me/me/issues/5"]);
    const reasons = calls.filter((c) => c.method === "PATCH").map((c) => c.body.state_reason);
    expect(reasons).toEqual(["completed", "not_planned", "not_planned"]);
    expect(calls.some((c) => c.path.includes("/issues/3"))).toBe(false);
    expect(calls.some((c) => c.path.includes("/issues/4"))).toBe(false);
  });

  test("a corrupt visitors file is treated as empty", async () => {
    dir = await mkdtemp(join(tmpdir(), "gb-"));
    const p = join(dir, "visitors.json");
    await Bun.write(p, "{oops");
    expect(await readVisitors(p)).toEqual([]);
  });
});

describe("guestbook section", () => {
  test("renders an empty state", () => {
    expect(guestbook([], {}, 24, themes.dark)).toContain("THE SKY IS EMPTY");
  });
  test("caps visitors at max and falls back to initials without avatars", () => {
    const visitors = Array.from({ length: 30 }, (_, i) => ({ login: `user${i}`, at: `2026-01-${String(i + 1).padStart(2, "0")}` }));
    const svg = guestbook(visitors, {}, 24, themes.light);
    expect(svg).toContain("@user23");
    expect(svg).not.toContain("@user24");
    expect(svg).toContain("30 VISITORS HAVE SIGNED");
    expect(svg).not.toContain("<image");
  });
});
