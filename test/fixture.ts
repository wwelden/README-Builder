import { join } from "node:path";
import { loadConfig } from "../src/config";
import { resolveProfile } from "../src/resolve";
import type { GithubData } from "../src/types";

export const EXAMPLE = join(import.meta.dir, "..", "examples", "wwelden", "profile.yaml");
export const config = await loadConfig(EXAMPLE);
/** The real example profile, resolved without GitHub facts (as CI sees private repos). */
export const profile = resolveProfile(config, null).profile;

export const gh: GithubData = {
  login: "wwelden",
  fetchedAt: "2026-12-04T00:00:00Z",
  avatar: null,
  totalContributions: 1234,
  weeks: [[{ date: "2026-12-01", count: 3, level: 2 }]],
  publicRepos: 25,
  followers: 11,
  repos: {},
};
