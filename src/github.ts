import type { ContributionDay, GithubData } from "./types";

const LEVELS: Record<string, number> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

const QUERY = `query($login:String!){user(login:$login){avatarUrl(size:240) contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;

/**
 * Token for the GraphQL API, which has no anonymous access. In Actions use a fine-grained PAT
 * (secret PROFILE_TOKEN) so private contributions count; GITHUB_TOKEN only sees public ones.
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

export function parseCalendar(raw: unknown): { total: number; weeks: ContributionDay[][] } {
  const cal = (raw as any)?.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal || !Array.isArray(cal.weeks)) throw new Error("GitHub response had no contribution calendar");
  const weeks: ContributionDay[][] = cal.weeks.map((w: any) =>
    (w.contributionDays ?? []).map((d: any) => ({
      date: String(d.date),
      count: Number(d.contributionCount) || 0,
      level: LEVELS[d.contributionLevel] ?? 0,
    })),
  );
  return { total: Number(cal.totalContributions) || 0, weeks };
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

export async function fetchGithub(login: string, token: string): Promise<GithubData> {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      authorization: `bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "readme-builder",
    },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL returned ${res.status}`);
  const json = await res.json();
  if ((json as any).errors?.length) throw new Error(`GitHub GraphQL: ${(json as any).errors[0].message}`);
  const { total, weeks } = parseCalendar(json);
  const avatarUrl = (json as any).data.user.avatarUrl as string | undefined;
  return {
    login,
    fetchedAt: new Date().toISOString(),
    avatar: avatarUrl ? await embedImage(avatarUrl) : null,
    totalContributions: total,
    weeks,
  };
}

/**
 * Live data when possible, else the last good copy in data/github.json, else null (sections
 * that need it fall back to a placeholder or hide the stat). A failed fetch never blanks the README.
 */
export async function loadGithub(
  login: string,
  opts: { offline: boolean; cachePath: string },
): Promise<{ data: GithubData | null; source: "live" | "cache" | "none"; warning?: string }> {
  const cacheFile = Bun.file(opts.cachePath);
  const readCache = async (): Promise<GithubData | null> => {
    if (!(await cacheFile.exists())) return null;
    try {
      const cached = (await cacheFile.json()) as GithubData;
      return cached.login === login ? cached : null;
    } catch {
      return null;
    }
  };

  let warning: string | undefined;
  if (!opts.offline) {
    const token = await findToken();
    if (!token) {
      warning = "no GitHub token (set PROFILE_TOKEN or run `gh auth login`)";
    } else {
      try {
        const data = await fetchGithub(login, token);
        await Bun.write(opts.cachePath, JSON.stringify(data));
        return { data, source: "live" };
      } catch (err) {
        warning = (err as Error).message;
      }
    }
  }
  const cached = await readCache();
  return { data: cached, source: cached ? "cache" : "none", warning };
}
