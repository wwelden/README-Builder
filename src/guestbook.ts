// The guestbook: visitors open a prefilled issue, `readme-builder guestbook` turns each one into
// a star (their login and avatar, never free text), thanks them and closes the issue.

import type { Visitor } from "./types";

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
/** Issue titles that count as signing: "✦ star", "⭐ Star", "star: hi"... */
const SIGN = /^\s*(?:✦|⭐|\*)?\s*star\b/i;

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
export function addVisitors(existing: Visitor[], incoming: Visitor[]): Visitor[] {
  const byLogin = new Map<string, Visitor>();
  for (const v of [...existing, ...incoming]) {
    if (!isValidLogin(v.login)) continue;
    const key = v.login.toLowerCase();
    const prev = byLogin.get(key);
    if (!prev || v.at > prev.at) byLogin.set(key, { login: v.login, at: v.at });
  }
  return [...byLogin.values()].sort((a, b) => b.at.localeCompare(a.at));
}

export async function readVisitors(path: string): Promise<Visitor[]> {
  const file = Bun.file(path);
  if (!(await file.exists())) return [];
  try {
    const raw = await file.json();
    return Array.isArray(raw) ? addVisitors([], raw) : [];
  } catch {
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
 */
export async function syncGuestbook(opts: {
  repo: string;
  owner: string;
  token: string;
  visitorsPath: string;
  log?: (msg: string) => void;
}): Promise<{ added: string[]; visitors: Visitor[] }> {
  const log = opts.log ?? console.log;
  const issues = await gh<Issue[]>(opts.token, `/repos/${opts.repo}/issues?state=open&per_page=100`);
  const signing = issues.filter((i) => !i.pull_request && isSigning(i.title));
  const existing = await readVisitors(opts.visitorsPath);
  const incoming: Visitor[] = [];
  const handled: { issue: Issue; ok: boolean }[] = [];

  for (const issue of signing) {
    const login = issue.user?.login;
    const ok = issue.user?.type === "User" && isValidLogin(login) && login.toLowerCase() !== opts.owner.toLowerCase();
    if (ok) incoming.push({ login, at: issue.created_at });
    handled.push({ issue, ok });
  }

  const visitors = addVisitors(existing, incoming);
  if (incoming.length) await Bun.write(opts.visitorsPath, `${JSON.stringify(visitors, null, 2)}\n`);

  for (const { issue, ok } of handled) {
    const body = ok
      ? `Thanks for stopping by, @${issue.user!.login}! ✦ You're in the guestbook constellation now; the README refreshes in a minute or two.`
      : "Thanks! Only GitHub user accounts can sign the guestbook, so this one is closed without adding a star.";
    await gh(opts.token, `/repos/${opts.repo}/issues/${issue.number}/comments`, { method: "POST", body: JSON.stringify({ body }) });
    await gh(opts.token, `/repos/${opts.repo}/issues/${issue.number}`, {
      method: "PATCH",
      body: JSON.stringify({ state: "closed", state_reason: ok ? "completed" : "not_planned" }),
    });
    log(`#${issue.number} ${ok ? `added ${issue.user!.login}` : "skipped (not a user)"}`);
  }
  return { added: incoming.map((v) => v.login), visitors };
}

/** Avatars embedded as data URIs (SVGs in a README can't load external images). */
export async function fetchAvatars(visitors: Visitor[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    visitors.map(async (v) => {
      try {
        const res = await fetch(`https://github.com/${v.login}.png?size=64`);
        const type = res.headers.get("content-type")?.split(";")[0] ?? "";
        if (!res.ok || !type.startsWith("image/")) return;
        out[v.login.toLowerCase()] = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
      } catch {
        // Fall back to an initial in the SVG.
      }
    }),
  );
  return out;
}
