import type { ContributionDay, GithubData, RepoFacts } from "./types";

const LEVELS: Record<string, number> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

const REPO_FIELDS = `nameWithOwner url description homepageUrl isPrivate isArchived pushedAt stargazerCount
primaryLanguage{name} languages(first:6,orderBy:{field:SIZE,direction:DESC}){nodes{name}}
repositoryTopics(first:8){nodes{topic{name}}}`;

export function buildQuery(repos: string[]): string {
  const repoParts = repos.map((full, i) => {
    const [owner, name] = full.split("/");
    return `r${i}: repository(owner:${JSON.stringify(owner)}, name:${JSON.stringify(name)}){${REPO_FIELDS}}`;
  });
  // repositoryOwner resolves users and organizations; only users have followers and a calendar.
  return `query($login:String!){repositoryOwner(login:$login){__typename avatarUrl(size:240) repositories(privacy:PUBLIC){totalCount}
... on User{followers{totalCount} contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}
${repoParts.join("\n")}}`;
}

/**
 * Token for the GraphQL API, which has no anonymous access. In Actions the built-in GITHUB_TOKEN
 * is enough for public data; locally the build falls back to `gh auth token`.
 */
export async function findToken(): Promise<string | null> {
  const fromEnv = process.env.PROFILE_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (fromEnv) return fromEnv;
  try {
    const proc = Bun.spawn(["gh", "auth", "token"], { stdout: "pipe", stderr: "ignore" });
    const out = (await new Response(proc.stdout).text()).trim();
    return (await proc.exited) === 0 && out ? out : null;
  } catch {
    return null;
  }
}

/** The owner's contribution calendar, or null for an owner without one (an organization). */
export function parseCalendar(raw: unknown): { total: number; weeks: ContributionDay[][] } | null {
  const owner = (raw as any)?.data?.repositoryOwner;
  if (!owner) throw new Error("GitHub response had no repository owner");
  const cal = owner.contributionsCollection?.contributionCalendar;
  if (!cal) {
    // Only organizations lack one; otherwise the response is incomplete and the cache should win.
    if (owner.__typename !== "Organization") throw new Error("GitHub response had no contribution calendar");
    return null;
  }
  if (!Array.isArray(cal.weeks)) throw new Error("GitHub response had a malformed contribution calendar");
  const weeks: ContributionDay[][] = cal.weeks.map((w: any) =>
    (w.contributionDays ?? []).map((d: any) => ({
      date: String(d.date),
      count: Number(d.contributionCount) || 0,
      level: LEVELS[d.contributionLevel] ?? 0,
    })),
  );
  return { total: Number(cal.totalContributions) || 0, weeks };
}

export function parseRepo(node: any): RepoFacts | null {
  if (!node?.nameWithOwner) return null;
  return {
    repo: String(node.nameWithOwner),
    url: String(node.url),
    description: node.description || null,
    homepage: node.homepageUrl || null,
    private: Boolean(node.isPrivate),
    archived: Boolean(node.isArchived),
    pushedAt: node.pushedAt ?? null,
    stars: Number(node.stargazerCount) || 0,
    language: node.primaryLanguage?.name ?? null,
    languages: (node.languages?.nodes ?? []).map((n: any) => String(n.name)),
    topics: (node.repositoryTopics?.nodes ?? []).map((n: any) => String(n.topic.name)),
  };
}

async function embedImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const type = res.headers.get("content-type")?.split(";")[0] || "image/png";
    if (!type.startsWith("image/")) return null;
    const b64 = Buffer.from(await res.arrayBuffer()).toString("base64");
    return `data:${type};base64,${b64}`;
  } catch {
    return null;
  }
}

/**
 * One GraphQL request for the owner's avatar and calendar (users only) plus facts for every listed repo. A repo the token
 * can't see (private, renamed, deleted) comes back null with a per-field error; that's reported as
 * a warning, not a failure, so one bad entry never blocks the README.
 */
export async function fetchGithub(
  login: string,
  repos: string[],
  token: string,
): Promise<{ data: GithubData; warnings: string[] }> {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${token}`, "content-type": "application/json", "user-agent": "readme-builder" },
    body: JSON.stringify({ query: buildQuery(repos), variables: { login } }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL returned ${res.status}`);
  const json = (await res.json()) as any;
  if (!json?.data?.repositoryOwner) {
    throw new Error(`GitHub GraphQL: ${json?.errors?.[0]?.message ?? "no user or organization in response"}`);
  }
  const calendar = parseCalendar(json);
  const facts: Record<string, RepoFacts> = {};
  const warnings: string[] = [];
  repos.forEach((full, i) => {
    const parsed = parseRepo(json.data[`r${i}`]);
    if (parsed) facts[full.toLowerCase()] = parsed;
    else warnings.push(`can't read ${full} (private without access, renamed or deleted); using profile fields only`);
  });
  const owner = json.data.repositoryOwner;
  return {
    data: {
      login,
      fetchedAt: new Date().toISOString(),
      avatar: owner.avatarUrl ? await embedImage(owner.avatarUrl) : null,
      totalContributions: calendar?.total ?? null,
      weeks: calendar?.weeks ?? [],
      publicRepos: owner.repositories?.totalCount ?? null,
      followers: owner.followers?.totalCount ?? null,
      repos: facts,
    },
    warnings,
  };
}

/** Normalise a cached file written by any earlier version. */
function fromCache(raw: any, login: string): GithubData | null {
  if (!raw || raw.login !== login || !Array.isArray(raw.weeks)) return null;
  return { publicRepos: null, followers: null, repos: {}, ...raw };
}

/**
 * Live data when possible, else the last good copy in the cache file, else null (sections that
 * need it drop out or hide the stat). A failed fetch never blanks the README.
 */
export async function loadGithub(
  login: string,
  opts: { offline: boolean; cachePath: string; repos?: string[] },
): Promise<{ data: GithubData | null; source: "live" | "cache" | "none"; warnings: string[] }> {
  const cacheFile = Bun.file(opts.cachePath);
  const readCache = async (): Promise<GithubData | null> => {
    if (!(await cacheFile.exists())) return null;
    try {
      return fromCache(await cacheFile.json(), login);
    } catch {
      return null;
    }
  };

  const warnings: string[] = [];
  if (!opts.offline) {
    const token = await findToken();
    if (!token) {
      warnings.push("no GitHub token (set GITHUB_TOKEN or run `gh auth login`)");
    } else {
      try {
        const { data, warnings: w } = await fetchGithub(login, opts.repos ?? [], token);
        await Bun.write(opts.cachePath, JSON.stringify(data));
        return { data, source: "live", warnings: w };
      } catch (err) {
        warnings.push((err as Error).message);
      }
    }
  }
  const cached = await readCache();
  return { data: cached, source: cached ? "cache" : "none", warnings };
}
