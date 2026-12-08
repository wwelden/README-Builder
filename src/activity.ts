// What changed on GitHub that the profile might want to reflect. Built for the maintenance agent:
// it reports facts and leaves the judgement (feature it? reword it?) to the reader.

import type { Config } from "./config";

export interface RepoActivity {
  repo: string;
  description: string | null;
  homepage: string | null;
  language: string | null;
  topics: string[];
  createdAt: string;
  pushedAt: string;
  stars: number;
  fork: boolean;
  archived: boolean;
  /** Where the profile lists it, if it does. */
  inProfile: { tier: string; category: string } | null;
}

export interface ActivityReport {
  since: string;
  /** Repos pushed or created since `since`, newest first. */
  active: RepoActivity[];
  /** Listed in the profile but archived on GitHub. */
  archived: string[];
  /** Listed in the profile and owned by the user, but not among their public repos: private (expected for some), renamed or deleted. */
  notPublic: string[];
}

interface RestRepo {
  full_name: string;
  description: string | null;
  homepage: string | null;
  language: string | null;
  topics?: string[];
  created_at: string;
  /** Null for a repo that was created but never pushed. */
  pushed_at: string | null;
  stargazers_count: number;
  fork: boolean;
  archived: boolean;
}

export function summarize(cfg: Config, repos: RestRepo[], now: Date, days: number): ActivityReport {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const listed = new Map(cfg.projects.filter((p) => p.repo).map((p) => [p.repo!.toLowerCase(), p]));
  const toActivity = (r: RestRepo): RepoActivity => {
    const p = listed.get(r.full_name.toLowerCase());
    return {
      repo: r.full_name,
      description: r.description,
      homepage: r.homepage || null,
      language: r.language,
      topics: r.topics ?? [],
      createdAt: r.created_at,
      pushedAt: r.pushed_at ?? r.created_at,
      stars: r.stargazers_count,
      fork: r.fork,
      archived: r.archived,
      inProfile: p ? { tier: p.tier, category: p.category } : null,
    };
  };
  const byName = new Map(repos.map((r) => [r.full_name.toLowerCase(), r]));
  const owner = cfg.login.toLowerCase();
  return {
    since,
    active: repos
      .filter((r) => (r.pushed_at ?? r.created_at) >= since || r.created_at >= since)
      // The profile repo itself: <user>/<user>, or <org>/.github for an organization.
      .filter((r) => ![`${owner}/${owner}`, `${owner}/.github`].includes(r.full_name.toLowerCase()))
      .sort((a, b) => (b.pushed_at ?? b.created_at).localeCompare(a.pushed_at ?? a.created_at))
      .map(toActivity),
    archived: [...listed.keys()].filter((k) => byName.get(k)?.archived).map((k) => byName.get(k)!.full_name),
    notPublic: [...listed.entries()]
      .filter(([k]) => k.startsWith(`${owner}/`) && !byName.has(k))
      .map(([, p]) => p.repo!),
  };
}

/** The user's public repos via REST; works without a token (60 requests/hour). */
export async function fetchRepos(login: string, token: string | null): Promise<RestRepo[]> {
  const out: RestRepo[] = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed&page=${page}`, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "readme-builder",
        ...(token ? { authorization: `bearer ${token}` } : {}),
      },
    });
    if (!res.ok) throw new Error(`GitHub repos returned ${res.status}`);
    const batch = (await res.json()) as RestRepo[];
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}
