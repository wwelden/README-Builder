// Turns the profile file plus GitHub facts into the fully specified Profile the renderers draw.
// Profile fields always win; GitHub fills in whatever the profile leaves out.

import type { Config, ProjectEntry } from "./config";
import { streaks } from "./stats";
import type { GithubData, Link, Profile, Project, RepoFacts, Stat } from "./types";

/** "Ascii-Renderer" → "Ascii Renderer", "sheet_metal" → "Sheet Metal". */
export function prettyName(repoName: string): string {
  return repoName
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");
}

/** First sentence-ish chunk of a description, for the one-line summary. */
function oneLine(text: string, max = 110): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\s]+$/, "")}…`;
}

const TOPIC_NOISE = new Set(["hacktoberfest", "portfolio", "featured", "school-project", "coursework"]);

export function resolveProject(entry: ProjectEntry, facts: RepoFacts | undefined, warnings: string[]): Project {
  const repoName = entry.repo?.split("/")[1];
  const name = entry.name ?? (repoName ? prettyName(repoName) : "Untitled");

  const summarySource = entry.summary ?? entry.description ?? facts?.description;
  if (!summarySource) warnings.push(`${name}: no summary in the profile and no repo description; add a summary`);
  const summary = entry.summary ?? oneLine(summarySource ?? "");

  const lang = entry.lang ?? facts?.language ?? "Polyglot";

  const stack =
    entry.stack ??
    [...new Set([...(facts?.languages.slice(0, 3) ?? []), ...(facts?.topics.filter((t) => !TOPIC_NOISE.has(t)) ?? [])])].slice(0, 7);

  let links: Link[];
  if (entry.links) {
    links = entry.links;
  } else {
    links = [];
    if (facts?.homepage) links.push({ label: "Live", url: facts.homepage });
    if (entry.repo && !facts?.private) links.push({ label: "Repo", url: facts?.url ?? `https://github.com/${entry.repo}` });
    if (!links.length) warnings.push(`${name}: no links (private repo with no homepage); add links`);
  }

  return {
    name,
    repo: facts?.repo ?? entry.repo,
    category: entry.category,
    lang,
    summary,
    description: entry.description,
    stack,
    links,
    tier: entry.tier,
    details: entry.details,
    pushedAt: facts?.pushedAt ?? null,
    stars: facts?.stars,
  };
}

/** Default skill link: your repos in that language, or a search of your repos for the tool. */
export function skillUrl(name: string, login: string, isLanguage: boolean): string {
  const q = encodeURIComponent(name.toLowerCase());
  return isLanguage
    ? `https://github.com/${login}?tab=repositories&language=${q}`
    : `https://github.com/search?q=${encodeURIComponent(`user:${login} ${name}`)}&type=repositories`;
}

/** Fill `{token}` placeholders; null when a token has no data, so the stat is hidden. */
export function fillStat(value: string, cfg: Config, gh: GithubData | null): string | null {
  const s = gh?.weeks.length ? streaks(gh.weeks) : null;
  const values: Record<string, number | null> = {
    contributions: gh?.totalContributions ?? null,
    longestStreak: s?.longest ?? null,
    currentStreak: s?.current ?? null,
    publicRepos: gh?.publicRepos ?? null,
    followers: gh?.followers ?? null,
    projects: cfg.projects.length,
  };
  let missing = false;
  const out = value.replace(/\{(\w+)\}/g, (_, token: string) => {
    const v = values[token];
    if (v === null || v === undefined) {
      missing = true;
      return "";
    }
    return v.toLocaleString("en-US");
  });
  return missing ? null : out;
}

export function resolveProfile(cfg: Config, gh: GithubData | null): { profile: Profile; warnings: string[] } {
  const warnings: string[] = [];
  const projects = cfg.projects.map((entry) =>
    resolveProject(entry, entry.repo ? gh?.repos[entry.repo.toLowerCase()] : undefined, warnings),
  );
  const stats: Stat[] = cfg.stats.map((s) => ({ label: s.label, value: (data) => fillStat(s.value, cfg, data) }));
  return {
    profile: {
      login: cfg.login,
      name: cfg.name,
      status: cfg.status,
      headline: cfg.headline,
      meta: cfg.meta,
      links: cfg.links,
      stats,
      categories: cfg.categories,
      projects,
      skills: cfg.skills.map((g) => ({
        group: g.group,
        colored: g.colored,
        items: g.items.map((item) =>
          typeof item === "string" ? { name: item, url: skillUrl(item, cfg.login, Boolean(g.colored)) } : item,
        ),
      })),
      showGalaxy: cfg.galaxy,
      guestbook: cfg.guestbook,
      sections: cfg.sections,
    },
    warnings,
  };
}
