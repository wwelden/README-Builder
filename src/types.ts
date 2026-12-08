export interface Link {
  label: string;
  url: string;
  icon?: "linkedin" | "globe" | "resume" | "github" | "mail" | "x";
  iconOnly?: boolean;
}

export interface Category {
  id: string;
  /** Constellation name in the galaxy section. */
  name: string;
}

export interface Project {
  name: string;
  /** owner/name when the project is a GitHub repo. */
  repo?: string;
  /** Category id; decides which constellation the project's star sits in. */
  category: string;
  /** Main language; sets the star colour. Use "Polyglot" for multi-language projects. */
  lang: string;
  /** One line for the compact grid and the galaxy. */
  summary: string;
  /** Two or three lines for the featured card. Falls back to `summary`. */
  description?: string;
  stack: string[];
  /** First link is where the card image itself points. */
  links: Link[];
  /** "featured" gets a full card, "more" goes in the compact grid. Both appear in the galaxy. */
  tier: "featured" | "more";
  /** Markdown for the drawer under a featured card. */
  details?: string;
  pushedAt?: string | null;
  stars?: number;
}

export interface Skill {
  name: string;
  url: string;
}

export interface ContributionDay {
  date: string;
  count: number;
  /** 0 to 4, GitHub's quartile buckets. */
  level: number;
}

export interface RepoFacts {
  /** owner/name as GitHub spells it. */
  repo: string;
  url: string;
  description: string | null;
  homepage: string | null;
  private: boolean;
  archived: boolean;
  pushedAt: string | null;
  stars: number;
  language: string | null;
  languages: string[];
  topics: string[];
}

export interface GithubData {
  login: string;
  fetchedAt: string;
  /** Data URI; images inside SVGs must be embedded to show on GitHub. */
  avatar: string | null;
  /** Null for an owner without a contribution calendar (an organization). */
  totalContributions: number | null;
  /** Week columns, Sunday first, as GitHub's calendar returns them. Empty without a calendar. */
  weeks: ContributionDay[][];
  publicRepos: number | null;
  followers: number | null;
  /** Facts for the repos the profile lists, keyed by lower-case owner/name. */
  repos: Record<string, RepoFacts>;
}

export interface Stat {
  /** Return null to hide the stat (for example when live data is unavailable). */
  value: string | ((gh: GithubData | null) => string | null);
  label: string;
}

export interface Profile {
  login: string;
  name: string;
  /** Short status shown with a live dot, e.g. "Open to software engineering roles". */
  status?: string;
  headline: string;
  meta: string[];
  links: Link[];
  stats: Stat[];
  categories: Category[];
  projects: Project[];
  skills: { group: string; items: Skill[]; colored?: boolean }[];
  /** Show the project galaxy section. */
  showGalaxy?: boolean;
  guestbook?: { title: string; max: number; cta: string; repo?: string };
  /** Section titles, in README order. */
  sections: {
    galaxy: string;
    featured: string;
    more: string;
    skills: string;
  };
}

export interface Visitor {
  login: string;
  /** ISO time they signed. */
  at: string;
}

/** Data that isn't part of the profile file but feeds sections. */
export interface Extras {
  visitors: Visitor[];
  avatars: Record<string, string>;
}
