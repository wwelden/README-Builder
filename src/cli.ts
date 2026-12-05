#!/usr/bin/env bun
// readme-builder <command> [options]
//
//   build   --config profile.yaml --out .  [--offline] [--preview] [--asset-base URL]
//   check   --config profile.yaml          validate and print the resolved projects (no writes)
//   guestbook --config profile.yaml [--repo owner/name]   turn open "✦ star" issues into visitors
//   activity  --config profile.yaml [--days 30]          repos pushed/created lately vs. the profile (JSON)
//   schema                                  print the profile JSON Schema

import { parseArgs } from "node:util";
import { build } from "./build";
import { ConfigError, jsonSchema, loadConfig } from "./config";
import { findToken, loadGithub } from "./github";
import { syncGuestbook } from "./guestbook";
import { fetchRepos, summarize } from "./activity";
import { resolveProfile } from "./resolve";
import { dirname, join } from "node:path";

const { positionals, values } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    config: { type: "string", default: "profile.yaml" },
    out: { type: "string" },
    cache: { type: "string" },
    offline: { type: "boolean", default: false },
    preview: { type: "boolean", default: false },
    "asset-base": { type: "string" },
    strict: { type: "boolean", default: false },
    repo: { type: "string" },
    days: { type: "string", default: "30" },
  },
});

const command = positionals[0] ?? "build";

function report(warnings: string[]): void {
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (values.strict && warnings.length) {
    console.error(`${warnings.length} warning(s) with --strict`);
    process.exit(1);
  }
}

try {
  if (command === "build") {
    const { warnings } = await build({
      configPath: values.config!,
      outDir: values.out ?? dirname(values.config!),
      cachePath: values.cache,
      offline: values.offline,
      preview: values.preview,
      assetBase: values["asset-base"],
    });
    report(warnings);
  } else if (command === "check") {
    const cfg = await loadConfig(values.config!);
    const gh = await loadGithub(cfg.login, {
      offline: values.offline!,
      cachePath: values.cache ?? join(dirname(values.config!), "data", "github.json"),
      repos: cfg.projects.flatMap((p) => (p.repo ? [p.repo] : [])),
    });
    const { profile, warnings } = resolveProfile(cfg, gh.data);
    console.log(
      JSON.stringify(
        profile.projects.map((p) => ({
          name: p.name,
          tier: p.tier,
          category: p.category,
          lang: p.lang,
          summary: p.summary,
          links: p.links.map((l) => `${l.label}: ${l.url}`),
          pushedAt: p.repo ? gh.data?.repos[p.repo.toLowerCase()]?.pushedAt ?? null : null,
        })),
        null,
        2,
      ),
    );
    console.log(`OK: ${profile.projects.length} projects, GitHub data ${gh.source}`);
    report([...gh.warnings, ...warnings]);
  } else if (command === "guestbook") {
    const cfg = await loadConfig(values.config!);
    if (!cfg.guestbook) throw new ConfigError("the profile has no guestbook: section, so there's nothing to sync");
    const token = await findToken();
    if (!token) throw new ConfigError("guestbook needs a GitHub token with issues: write");
    const repo = values.repo ?? cfg.guestbook.repo ?? `${cfg.login}/${cfg.login}`;
    const { added, failed } = await syncGuestbook({
      repo,
      owner: cfg.login,
      token,
      visitorsPath: join(dirname(values.config!), "data", "visitors.json"),
    });
    console.log(added.length ? `Added ${added.join(", ")}` : "No new visitors");
    // Visitors are already saved; a non-zero exit would stop the workflow committing them.
    if (failed.length) console.warn(`warning: couldn't close #${failed.join(", #")}; retrying next run`);
  } else if (command === "activity") {
    const days = Number(values.days);
    if (!Number.isInteger(days) || days < 1) throw new ConfigError(`--days must be a whole number of days, got "${values.days}"`);
    const cfg = await loadConfig(values.config!);
    const repos = await fetchRepos(cfg.login, await findToken());
    console.log(JSON.stringify(summarize(cfg, repos, new Date(), days), null, 2));
  } else if (command === "schema") {
    console.log(JSON.stringify(jsonSchema(), null, 2));
  } else {
    console.error(`unknown command "${command}"; use build, check, activity, guestbook or schema`);
    process.exit(2);
  }
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}
