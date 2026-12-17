import { afterEach, describe, expect, mock, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addVisitors, fetchAvatars, isSigning, isValidLogin, readVisitors, signUrl, syncGuestbook } from "../src/guestbook";
import { guestbook } from "../src/sections/guestbook";
import { themes } from "../src/theme";

describe("rules", () => {
  test("signing titles", () => {
    for (const t of ["✦ star", "⭐ Star", "star", "  STAR  ", "✦ star!"]) expect(isSigning(t)).toBe(true);
    // Real issues that merely start with "star" are left alone.
    for (const t of ["Star count is wrong in the hero", "starship idea", "star: hi", "bug: star broken", "", null]) {
      expect(isSigning(t)).toBe(false);
    }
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
        { login: "noDate" },
        null,
        { login: "badDate", at: "yesterday" },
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
    const comments = calls.filter((c) => c.method === "POST").map((c) => c.body.body as string);
    expect(comments[0]).toContain("@alice");
    expect(comments[1]).toContain("Only GitHub user accounts");
    expect(comments[2]).toContain("owner's own star");
    // Each issue is closed before it's thanked, so a failed close never leaves a false "you're in".
    const order = calls.filter((c) => c.path.startsWith("/repos/me/me/issues/1")).map((c) => c.method);
    expect(order).toEqual(["PATCH", "POST"]);
    expect(calls.some((c) => c.path.includes("/issues/3"))).toBe(false);
    expect(calls.some((c) => c.path.includes("/issues/4"))).toBe(false);
  });

  test("a corrupt visitors file renders as empty but is never overwritten by a sync", async () => {
    dir = await mkdtemp(join(tmpdir(), "gb-"));
    const p = join(dir, "visitors.json");
    await Bun.write(p, "{oops");
    expect(await readVisitors(p)).toEqual([]);
    await expect(readVisitors(p, true)).rejects.toThrow(/can't read/);

    globalThis.fetch = mock(async () =>
      Response.json([{ number: 1, title: "✦ star", created_at: "2026-12-01T00:00:00Z", user: { login: "alice", type: "User" } }]),
    ) as unknown as typeof fetch;
    await expect(syncGuestbook({ repo: "me/me", owner: "me", token: "t", visitorsPath: p, log: () => {} })).rejects.toThrow();
    expect(await Bun.file(p).text()).toBe("{oops");
  });

  test("one bad row doesn't cost the others", async () => {
    dir = await mkdtemp(join(tmpdir(), "gb-"));
    const p = join(dir, "visitors.json");
    await Bun.write(p, JSON.stringify([{ login: "keep", at: "2026-01-01T00:00:00Z" }, { login: "x" }, null]));
    expect((await readVisitors(p, true)).map((v) => v.login)).toEqual(["keep"]);
  });

  test("a failure on one issue doesn't stop the sweep, and the visitor is still saved", async () => {
    dir = await mkdtemp(join(tmpdir(), "gb-"));
    const visitorsPath = join(dir, "visitors.json");
    const patched: string[] = [];
    globalThis.fetch = mock(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url).replace("https://api.github.com", "");
      if (path.includes("/issues?")) {
        return Response.json([
          { number: 1, title: "✦ star", created_at: "2026-12-01T00:00:00Z", user: { login: "alice", type: "User" } },
          { number: 2, title: "✦ star", created_at: "2026-12-02T00:00:00Z", user: { login: "bob", type: "User" } },
          { number: 3, title: "✦ star", created_at: "2026-12-03T00:00:00Z", user: { login: "carol", type: "User" } },
        ]);
      }
      if (init?.method === "PATCH") {
        if (path.endsWith("/2")) return new Response("locked", { status: 403 });
        patched.push(path);
      }
      return Response.json({});
    }) as unknown as typeof fetch;
    const res = await syncGuestbook({ repo: "me/me", owner: "me", token: "t", visitorsPath, log: () => {} });
    expect(res.failed).toEqual([2]);
    expect(patched).toEqual(["/repos/me/me/issues/1", "/repos/me/me/issues/3"]);
    expect((await readVisitors(visitorsPath)).map((v) => v.login).sort()).toEqual(["alice", "bob", "carol"]);
  });

  test("pages through more than 100 open issues", async () => {
    dir = await mkdtemp(join(tmpdir(), "gb-"));
    const filler = Array.from({ length: 100 }, (_, i) => ({ number: 1000 + i, title: "bug", created_at: "2026-01-01T00:00:00Z", user: { login: "x", type: "User" } }));
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const path = String(url);
      if (path.endsWith("&page=1")) return Response.json(filler);
      if (path.endsWith("&page=2")) {
        return Response.json([{ number: 7, title: "✦ star", created_at: "2026-12-01T00:00:00Z", user: { login: "late", type: "User" } }]);
      }
      return Response.json({});
    }) as unknown as typeof fetch;
    const res = await syncGuestbook({ repo: "me/me", owner: "me", token: "t", visitorsPath: join(dir, "v.json"), log: () => {} });
    expect(res.added).toEqual(["late"]);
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

describe("fetchAvatars", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("embeds image avatars and skips failed, non-image and erroring fetches", async () => {
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const login = /github\.com\/([^.]+)\.png/.exec(String(url))?.[1];
      if (login === "Alice") return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png; charset=binary" } });
      if (login === "html") return new Response("<html>", { headers: { "content-type": "text/html" } });
      if (login === "gone") return new Response("", { status: 404, headers: { "content-type": "image/png" } });
      throw new Error("network down");
    }) as unknown as typeof fetch;
    const at = "2026-12-01T00:00:00Z";
    const avatars = await fetchAvatars(["Alice", "html", "gone", "offline"].map((login) => ({ login, at })));
    expect(avatars).toEqual({ alice: "data:image/png;base64,AQID" });
  });
});
