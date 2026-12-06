// The profile file schema. This is the contract between you (or the maintenance agent) and the
// renderer: anything that passes validation renders, and anything that doesn't fails with a
// message naming the field.

import { z } from "zod";

const url = z
  .string()
  .min(1)
  .refine((u) => /^(https?:\/\/|mailto:)/i.test(u) || !/^[a-z][a-z0-9+.-]*:/i.test(u), {
    message: "must be an http(s) or mailto: URL, or a relative path",
  });

export const LinkSchema = z.object({
  label: z.string().min(1).max(40),
  url,
  icon: z
    .enum(["linkedin", "globe", "resume", "github", "mail", "x"])
    .optional()
    .describe("Icon for profile link buttons. Inferred from the URL when omitted."),
  iconOnly: z
    .boolean()
    .optional()
    .describe("Draw the profile link button with just its icon, centred. The label stays as the image's alt text."),
});

export const ProjectSchema = z
  .object({
    repo: z
      .string()
      .regex(/^[\w.-]+\/[\w.-]+$/, "must look like owner/name")
      .optional()
      .describe("GitHub repo. Description, homepage, languages and topics are filled in from it."),
    name: z.string().min(1).max(40).optional().describe("Display name. Defaults to the repo name."),
    category: z.string().min(1).describe("Category id; decides the constellation."),
    tier: z
      .enum(["featured", "more"])
      .default("more")
      .describe("featured: taller tile under Featured work, with notes in the shared drawer. more: tile under Also built."),
    lang: z.string().optional().describe("Main language (star colour). Defaults to the repo's primary language."),
    summary: z.string().max(110).optional().describe("One line. Defaults to the repo description."),
    description: z.string().max(260).optional().describe("Two or three lines for featured tiles."),
    stack: z.array(z.string().min(1).max(24)).max(12).optional().describe("Defaults to repo languages and topics."),
    links: z
      .array(LinkSchema)
      .max(4)
      .optional()
      .describe("First link is where the card points. Defaults to homepage (Live) and repo (Repo, if public)."),
    details: z
      .string()
      .max(1500)
      .optional()
      .describe("Markdown for this project's part of the drawer under the featured tiles: highlights, what's next."),
  })
  .strict()
  .refine((p) => p.repo || p.name, { message: "needs a repo or a name" });

/** Tokens a stat value may contain; filled from GitHub data at build time. */
export const STAT_TOKENS = ["contributions", "longestStreak", "currentStreak", "publicRepos", "followers", "projects"] as const;

export const StatSchema = z.object({
  value: z
    .string()
    .min(1)
    .max(16)
    .refine((v) => [...v.matchAll(/\{(\w+)\}/g)].every((m) => (STAT_TOKENS as readonly string[]).includes(m[1]!)), {
      message: `unknown token; use one of ${STAT_TOKENS.map((t) => `{${t}}`).join(", ")}`,
    }),
  label: z.string().min(1).max(32),
});

export const ConfigSchema = z
  .object({
    login: z.string().min(1),
    name: z.string().min(1).max(40),
    status: z.string().max(60).optional(),
    headline: z.string().min(1).max(140),
    meta: z.array(z.string().max(60)).max(4).default([]),
    links: z.array(LinkSchema).max(6).default([]),
    stats: z.array(StatSchema).max(5).default([]),
    galaxy: z.boolean().default(false).describe("Show the project galaxy (constellations by category)."),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1).max(32) })).min(1),
    projects: z.array(ProjectSchema).min(1),
    skills: z
      .array(
        z.object({
          group: z.string().min(1).max(24),
          items: z.array(z.union([z.string().min(1).max(24), z.object({ name: z.string().min(1).max(24), url })])),
          colored: z.boolean().optional().describe("Language group: dots in language colours, links filter your repos."),
        }),
      )
      .default([]),
    guestbook: z
      .object({
        title: z.string().max(40).default("Guestbook"),
        max: z.number().int().min(1).max(48).default(24),
        cta: z.string().max(30).default("✦ Leave a star"),
        repo: z
          .string()
          .regex(/^[\w.-]+\/[\w.-]+$/, "must look like owner/name")
          .optional()
          .describe("Repo whose issues are the guestbook. Defaults to <login>/<login>."),
      })
      .optional()
      .describe("Visitors sign by opening a prefilled issue; needs the guestbook workflow in the profile repo."),
    sections: z
      .object({
        galaxy: z.string().default("Project galaxy"),
        featured: z.string().default("Featured work"),
        more: z.string().default("Also built"),
        skills: z.string().default("Toolkit"),
      })
      .default({ galaxy: "Project galaxy", featured: "Featured work", more: "Also built", skills: "Toolkit" }),
  })
  .strict()
  .superRefine((cfg, ctx) => {
    const ids = new Set(cfg.categories.map((c) => c.id));
    cfg.projects.forEach((p, i) => {
      if (!ids.has(p.category)) {
        ctx.addIssue({
          code: "custom",
          path: ["projects", i, "category"],
          message: `unknown category "${p.category}"; known: ${[...ids].join(", ")}`,
        });
      }
    });
    const seen = new Map<string, number>();
    cfg.projects.forEach((p, i) => {
      const key = (p.repo ?? p.name ?? "").toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", path: ["projects", i], message: `duplicate of projects[${seen.get(key)}]` });
      }
      seen.set(key, i);
    });
  });

export type Config = z.infer<typeof ConfigSchema>;
export type ProjectEntry = z.infer<typeof ProjectSchema>;

export class ConfigError extends Error {}

export function parseConfig(source: string): Config {
  let raw: unknown;
  try {
    raw = Bun.YAML.parse(source);
  } catch (err) {
    throw new ConfigError(`profile is not valid YAML: ${(err as Error).message}`);
  }
  const result = ConfigSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new ConfigError(`profile has ${lines.length} problem(s):\n${lines.join("\n")}`);
  }
  return result.data;
}

export async function loadConfig(path: string): Promise<Config> {
  const file = Bun.file(path);
  if (!(await file.exists())) throw new ConfigError(`no profile at ${path}`);
  return parseConfig(await file.text());
}

export function jsonSchema(): unknown {
  return z.toJSONSchema(ConfigSchema, { io: "input" });
}
