#!/usr/bin/env bun
// readme-builder <command> [options]
//
//   build   --config profile.yaml --out .  [--offline] [--preview] [--asset-base URL]
//   check   --config profile.yaml          validate and print the resolved projects (no writes)
//   schema                                  print the profile JSON Schema

import { parseArgs } from "node:util";
import { build } from "./build";
import { ConfigError, jsonSchema, loadConfig } from "./config";
import { loadGithub } from "./github";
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
  } else if (command === "schema") {
    console.log(JSON.stringify(jsonSchema(), null, 2));
  } else {
    console.error(`unknown command "${command}"; use build, check or schema`);
    process.exit(2);
  }
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}
