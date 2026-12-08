import { afterEach, describe, expect, test } from "bun:test";
import { buildQuery, fetchGithub, parseCalendar } from "../src/github";
import { fillStat } from "../src/resolve";
import { plan } from "../src/build";
import { hero } from "../src/sections/hero";
import { contributions } from "../src/sections/contributions";
import { themes } from "../src/theme";
import { config, gh, profile } from "./fixture";
import type { GithubData } from "../src/types";

// An organization has an avatar and public repos but no followers or contribution calendar.
const org: GithubData = { ...gh, login: "some-org", avatar: "data:image/png;base64,AA==", totalContributions: null, weeks: [], followers: null };

describe("organization logins", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("the query looks up any repository owner, asking for user-only fields on users", () => {
    const q = buildQuery([]);
    expect(q).toContain("repositoryOwner(login:$login){__typename");
    expect(q).not.toMatch(/\buser\(login/);
    expect(q).toMatch(/\.\.\. on User\s*\{[^]*followers[^]*contributionsCollection/);
  });

  test("parseCalendar returns null for an owner without a calendar and throws when there's no owner", () => {
    expect(parseCalendar({ data: { repositoryOwner: { __typename: "Organization", avatarUrl: "x" } } })).toBeNull();
    // A user without a calendar is an incomplete response, so the last good cache is kept.
    expect(() => parseCalendar({ data: { repositoryOwner: { __typename: "User", avatarUrl: "x" } } })).toThrow();
    expect(() => parseCalendar({ data: { repositoryOwner: { avatarUrl: "x" } } })).toThrow();
    expect(() => parseCalendar({ data: { repositoryOwner: null } })).toThrow();
  });

  test("fetchGithub returns the avatar and repo count for an organization", async () => {
    globalThis.fetch = (async (url: string | URL | Request) => {
      if (String(url).includes("graphql")) {
        return Response.json({
          data: { repositoryOwner: { __typename: "Organization", avatarUrl: "https://avatars.example/o.png", repositories: { totalCount: 3 } } },
        });
      }
      return new Response(new Uint8Array([1, 2]), { headers: { "content-type": "image/png" } });
    }) as typeof fetch;
    const { data } = await fetchGithub("some-org", [], "token");
    expect(data.avatar).toBe("data:image/png;base64,AQI=");
    expect(data.publicRepos).toBe(3);
    expect(data.followers).toBeNull();
    expect(data.totalContributions).toBeNull();
    expect(data.weeks).toEqual([]);
  });

  test("without a calendar, contribution stats are hidden rather than shown as 0", () => {
    expect(fillStat("{contributions}", config, org)).toBeNull();
    expect(fillStat("{longestStreak}", config, org)).toBeNull();
    expect(fillStat("{currentStreak}", config, org)).toBeNull();
    expect(fillStat("{publicRepos}", config, org)).toBe("25");
  });

  test("the graph never says null contributions", () => {
    expect(contributions({ ...gh, totalContributions: null }, themes.dark)).not.toContain("null");
  });

  test("the README drops the graph but keeps the avatar", () => {
    const names = plan(profile, org).assets.map((s) => s.name);
    expect(names).not.toContain("contributions");
    expect(hero(profile, org, themes.dark)).toContain(`<image href="data:image/png;base64,AA=="`);
  });
});
