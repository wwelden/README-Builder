// The guestbook: visitors open a prefilled issue, `readme-builder guestbook` turns each one into
// a star (their login and avatar, never free text), thanks them and closes the issue.

import type { Visitor } from "./types";

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
/**
 * Only the prefilled title (give or take the symbol, case and a "!") counts as signing, so a real
 * issue like "Star count is wrong" is never swept up and closed.
 */
const SIGN = /^\s*(?:✦|⭐)?\s*star\s*!?\s*$/i;

export function isValidLogin(login: unknown): login is string {
  return typeof login === "string" && LOGIN.test(login);
}

export function isSigning(title: unknown): boolean {
  return typeof title === "string" && SIGN.test(title);
}

/** Prefilled "new issue" link for the call to action. */
export function signUrl(repo: string): string {
  const body =
    "Click **Create** (or **Submit new issue**) and an Action will add your avatar to the guestbook constellation on my profile within a minute or two.\n\nThanks for stopping by!";
  return `https://github.com/${repo}/issues/new?title=${encodeURIComponent("✦ star")}&body=${encodeURIComponent(body)}`;
}

/**
 * Add visitors, one star per login. Signing again moves you to the front instead of duplicating.
 * Most recent first.
 */
export function addVisitors(existing: unknown[], incoming: unknown[]): Visitor[] {
  const byLogin = new Map<string, Visitor>();
  for (const raw of [...existing, ...incoming]) {
    // Skip malformed entries one at a time; one bad row must never cost the rest.
    const v = raw as Partial<Visitor> | null;
    if (!v || !isValidLogin(v.login) || typeof v.at !== "string" || Number.isNaN(Date.parse(v.at))) continue;
    const key = v.login.toLowerCase();
    const prev = byLogin.get(key);
    if (!prev || v.at > prev.at) byLogin.set(key, { login: v.login, at: v.at });
  }
  return [...byLogin.values()].sort((a, b) => b.at.localeCompare(a.at));
}

export class VisitorsFileError extends Error {}

/**
 * Read visitors.json. For rendering, an unreadable file reads as empty; for writing (`strict`),
 * it throws, so a sync never overwrites a file it couldn't read and wipes the guestbook.
 */
export async function readVisitors(path: string, strict = false): Promise<Visitor[]> {
  const file = Bun.file(path);
  if (!(await file.exists())) return [];
  try {
    const raw = await file.json();
    if (!Array.isArray(raw)) throw new Error("not a JSON array");
    return addVisitors([], raw);
  } catch (err) {
    if (strict) throw new VisitorsFileError(`can't read ${path} (${(err as Error).message}); fix it before syncing`);
    return [];
  }
}

interface Issue {
  number: number;
  title: string;
  created_at: string;
  user: { login: string; type: string } | null;
  pull_request?: unknown;
}

async function gh<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    signal: AbortSignal.timeout(20_000),
    headers: {
      authorization: `bearer ${token}`,
      accept: "application/vnd.github+json",
      "user-agent": "readme-builder",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${init.method ?? "GET"} ${path} returned ${res.status}`);
  return (res.status === 204 ? null : await res.json()) as T;
}

/**
 * Process every open signing issue, not just the one that triggered the run: Actions drops queued
 * runs when several issues arrive at once, so each run sweeps up whatever is waiting.
 *
 * Order matters for failure: visitors are written first, then each issue is closed and only then
 * thanked. A failure on one issue is logged and the sweep moves on; an issue that couldn't be
 * closed stays open and is retried next run (adding a visitor twice is a no-op).
 */
export async function syncGuestbook(opts: {
  repo: string;
  owner: string;
  token: string;
  visitorsPath: string;
  log?: (msg: string) => void;
}): Promise<{ added: string[]; failed: number[]; visitors: Visitor[] }> {
  const log = opts.log ?? console.log;
  const issues: Issue[] = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await gh<Issue[]>(opts.token, `/repos/${opts.repo}/issues?state=open&per_page=100&page=${page}`);
    issues.push(...batch);
    if (batch.length < 100) break;
  }
  const signing = issues.filter((i) => !i.pull_request && isSigning(i.title));
  if (!signing.length) return { added: [], failed: [], visitors: await readVisitors(opts.visitorsPath) };

  const existing = await readVisitors(opts.visitorsPath, true);
  const incoming: Visitor[] = [];
  const handled: { issue: Issue; outcome: "added" | "owner" | "rejected" }[] = [];
  for (const issue of signing) {
    const login = issue.user?.login;
    const isOwner = typeof login === "string" && login.toLowerCase() === opts.owner.toLowerCase();
    const ok = !isOwner && issue.user?.type === "User" && isValidLogin(login);
    if (ok) incoming.push({ login, at: issue.created_at });
    handled.push({ issue, outcome: ok ? "added" : isOwner ? "owner" : "rejected" });
  }

  const visitors = addVisitors(existing, incoming);
  if (incoming.length) await Bun.write(opts.visitorsPath, `${JSON.stringify(visitors, null, 2)}\n`);

  const messages = {
    added: (l: string) =>
      `Thanks for stopping by, @${l}! ✦ You're in the guestbook constellation now; the README refreshes in a minute or two.`,
    owner: () => "That's the owner's own star, so it isn't added to the guestbook. (Testing the flow? It works.)",
    rejected: () => "Thanks! Only GitHub user accounts can sign the guestbook, so this one is closed without adding a star.",
  };
  const failed: number[] = [];
  for (const { issue, outcome } of handled) {
    const path = `/repos/${opts.repo}/issues/${issue.number}`;
    try {
      await gh(opts.token, path, {
        method: "PATCH",
        body: JSON.stringify({ state: "closed", state_reason: outcome === "added" ? "completed" : "not_planned" }),
      });
    } catch (err) {
      failed.push(issue.number);
      log(`#${issue.number} couldn't be closed (${(err as Error).message}); will retry next run`);
      continue;
    }
    try {
      await gh(opts.token, `${path}/comments`, { method: "POST", body: JSON.stringify({ body: messages[outcome](issue.user!.login) }) });
    } catch (err) {
      log(`#${issue.number} closed but the thank-you comment failed (${(err as Error).message})`);
    }
    log(`#${issue.number} ${outcome === "added" ? `added ${issue.user!.login}` : outcome}`);
  }
  return { added: incoming.map((v) => v.login), failed, visitors };
}

/** Avatars embedded as data URIs (SVGs in a README can't load external images). */
export async function fetchAvatars(visitors: Visitor[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    visitors.map(async (v) => {
      const uri = await avatarDataUri(v.login);
      if (uri) out[v.login.toLowerCase()] = uri;
    }),
  );
  return out;
}

/** One avatar as a data URI, or null when it can't be fetched or isn't an image: the SVG then shows an initial. */
async function avatarDataUri(login: string): Promise<string | null> {
  try {
    const res = await fetch(`https://github.com/${login}.png?size=64`, { signal: AbortSignal.timeout(10_000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !type.startsWith("image/")) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}
