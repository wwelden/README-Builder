import { mkdir, readdir, rm } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { loadConfig } from "./config";
import { loadGithub } from "./github";
import { resolveProfile } from "./resolve";
import { assetFile, linkLine, renderPreview, renderReadme, type Block } from "./readme";
import { button } from "./sections/button";
import { contributions } from "./sections/contributions";
import { galaxy } from "./sections/galaxy";
import { hero } from "./sections/hero";
import { tile } from "./sections/more";
import { pill, rowLabel } from "./sections/pill";
import { rule } from "./sections/rule";
import { shortDate } from "./stats";
import { esc, textWidth } from "./svg";
import { langColor, themes, type Theme } from "./theme";
import { fetchAvatars, readVisitors, signUrl } from "./guestbook";
import { guestbook } from "./sections/guestbook";
import type { Extras, GithubData, Profile, Project } from "./types";

/** One SVG asset, rendered once per theme. */
export interface Asset {
  name: string;
  render: (t: Theme) => string;
}

export interface Plan {
  assets: Asset[];
  blocks: Block[];
}

export function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/\+/g, "plus")
      .replace(/#/g, "sharp")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "x"
  );
}

function formatDate(iso: string): string {
  return `${shortDate(iso.slice(0, 10))}, ${iso.slice(0, 4)}`;
}

/** Markdown for one project's part of the "More about these projects" drawer. */
export function detailsBody(p: Project): string {
  const facts = [
    `**Stack:** ${p.stack.map(esc).join(", ")}`,
    p.links.length ? `**Links:** ${linkLine(p.links)}` : "",
    p.pushedAt ? `**Last push:** ${formatDate(p.pushedAt)}${p.stars ? ` · ★ ${p.stars}` : ""}` : "",
  ].filter(Boolean);
  return [`#### ${esc(p.name)}`, p.details?.trim() ?? "", facts.join("<br/>\n")].filter(Boolean).join("\n\n");
}

/**
 * The README, top to bottom. Every project, skill and section image links somewhere: a README
 * image can carry only one link, so anything individually clickable is its own image.
 */
export function plan(p: Profile, gh: GithubData | null, extras: Extras = { visitors: [], avatars: {} }): Plan {
  const featured = p.projects.filter((x) => x.tier === "featured");
  const extra = p.projects.filter((x) => x.tier === "more");
  const assets: Asset[] = [];
  const blocks: Block[] = [];
  const used = new Set<string>();
  /** Register an asset under a unique name (two names that slug the same get -2, -3...). */
  const add = (base: string, render: Asset["render"]) => {
    let name = base;
    for (let i = 2; used.has(name); i++) name = `${base}-${i}`;
    used.add(name);
    assets.push({ name, render });
    return name;
  };
  let n = 0;
  const heading = (title: string, note?: string) => {
    const num = ++n;
    const name = add(`rule-${num}`, (t) => rule(num, title, t, note));
    blocks.push({ kind: "image", img: { name, alt: title, width: "100%" }, spaced: true });
  };
  /** Two-per-row project tiles, each linked to its project; an odd last tile is centred. */
  const tiles = (projects: Project[], prefix: string, isFeatured: boolean) => {
    const imgs = projects.map((proj) => ({
        name: add(`${prefix}-${slug(proj.name)}`, (t) =>
          tile(proj, t, { featured: isFeatured, category: p.categories.find((c) => c.id === proj.category) }),
        ),
        alt: `${proj.name}: ${isFeatured ? (proj.description ?? proj.summary) : proj.summary}`,
        href: proj.links[0]?.url,
        width: "49.5%",
      }));
    const even = imgs.length - (imgs.length % 2);
    if (even) blocks.push({ kind: "row", imgs: imgs.slice(0, even) });
    if (even < imgs.length) blocks.push({ kind: "row", align: "center", imgs: imgs.slice(even) });
  };

  blocks.push({
    kind: "image",
    img: { name: add("hero", (t) => hero(p, gh, t)), alt: `${p.name}: ${p.headline}`, href: p.links[0]?.url, width: "100%" },
  });

  if (p.links.length) {
    blocks.push({
      kind: "row",
      align: "center",
      imgs: p.links.map((link) => ({ name: add(`link-${slug(link.label)}`, (t) => button(link, t)), alt: link.label, href: link.url })),
    });
  }

  // The contribution graph sits right under the title card, without a heading. Organizations
  // have no calendar, so they get no graph.
  if (gh && gh.totalContributions !== null && gh.weeks.length) {
    blocks.push({
      kind: "image",
      img: {
        name: add("contributions", (t) => contributions(gh, t)),
        alt: `${gh.totalContributions} contributions in the last year`,
        href: `https://github.com/${p.login}?tab=repositories&sort=updated`,
        width: "100%",
      },
    });
  }

  if (p.showGalaxy) {
    heading(p.sections.galaxy, `${p.projects.length} objects`);
    blocks.push({
      kind: "image",
      img: { name: add("galaxy", (t) => galaxy(p, t)), alt: `Project galaxy: ${p.projects.map((x) => x.name).join(", ")}`, width: "100%" },
    });
    // The galaxy is one image, so a pill per star makes each project clickable.
    blocks.push({
      kind: "row",
      align: "center",
      imgs: [...featured, ...extra].map((proj) => ({
        name: add(`star-${slug(proj.name)}`, (t) =>
          pill(proj.name, t, { dot: langColor(proj.lang, t), bright: proj.tier === "featured", arrow: true }),
        ),
        alt: `${proj.name}: ${proj.summary}`,
        href: proj.links[0]?.url,
      })),
    });
  }

  if (featured.length) {
    heading(p.sections.featured, `${featured.length} projects`);
    tiles(featured, "project", true);
    blocks.push({ kind: "details", summary: "More about these projects", body: featured.map(detailsBody).join("\n\n") });
  }

  if (p.skills.length) {
    heading(p.sections.skills);
    const labelW = Math.max(...p.skills.map((g) => textWidth(g.group.toUpperCase(), 10.5, true))) + 24;
    for (const g of p.skills) {
      blocks.push({
        kind: "row",
        imgs: [
          { name: add(`skills-${slug(g.group)}`, (t) => rowLabel(g.group, t, labelW)), alt: g.group },
          ...g.items.map((item) => ({
            name: add(`skill-${slug(item.name)}`, (t) => pill(item.name, t, { dot: g.colored ? langColor(item.name, t) : undefined })),
            alt: item.name,
            href: item.url,
          })),
        ],
      });
    }
  }

  if (extra.length) {
    heading(p.sections.more);
    tiles(extra, "more", false);
  }

  if (p.guestbook) {
    const g = p.guestbook;
    heading(g.title);
    const repo = g.repo ?? `${p.login}/${p.login}`;
    blocks.push({
      kind: "image",
      img: {
        name: add("guestbook", (t) => guestbook(extras.visitors, extras.avatars, g.max, t)),
        alt: extras.visitors.length ? `Guestbook: ${extras.visitors.slice(0, g.max).map((v) => v.login).join(", ")}` : "Guestbook",
        href: signUrl(repo),
        width: "100%",
      },
    });
    blocks.push({
      kind: "row",
      align: "center",
      imgs: [{ name: add("guestbook-cta", (t) => pill(g.cta, t, { bright: true, arrow: true })), alt: g.cta, href: signUrl(repo) }],
    });
  }

  return { assets, blocks };
}

export function hash(content: string): string {
  return new Bun.CryptoHasher("sha1").update(content).digest("hex").slice(0, 8);
}

export interface BuildOpts {
  configPath: string;
  outDir: string;
  /** Where the GitHub data cache lives. Defaults to data/github.json next to the profile. */
  cachePath?: string;
  offline?: boolean;
  /** Image URL prefix. Defaults to the profile repo's raw assets folder. */
  assetBase?: string;
  preview?: boolean;
  log?: (msg: string) => void;
}

/** Load, resolve, render and write. Returns warnings so callers (CI, the agent) can surface them. */
export async function build(o: BuildOpts): Promise<{ warnings: string[]; files: string[] }> {
  const log = o.log ?? console.log;
  const cfg = await loadConfig(o.configPath);
  const cachePath = o.cachePath ?? join(dirname(o.configPath), "data", "github.json");
  const repos = cfg.projects.flatMap((p) => (p.repo ? [p.repo] : []));

  const gh = await loadGithub(cfg.login, { offline: Boolean(o.offline), cachePath, repos });
  log(`GitHub data: ${gh.source}${gh.data ? ` (fetched ${gh.data.fetchedAt})` : ", contribution section skipped"}`);
  const { profile, warnings } = resolveProfile(cfg, gh.data);
  const allWarnings = [...gh.warnings, ...warnings];

  const assets = join(o.outDir, "assets");
  await mkdir(assets, { recursive: true });
  // Images the README being replaced points at. They are kept for one more build so a page
  // still showing that README (browser or CDN cache) doesn't get broken images.
  const readmePath = join(o.outDir, "README.md");
  const previous = new Set(
    (await Bun.file(readmePath).exists())
      ? [...(await Bun.file(readmePath).text()).matchAll(/(?:src|srcset)="[^"]*?([\w.+-]+\.svg)(?:\?[^"]*)?"/g)].map((m) => m[1]!)
      : [],
  );

  const visitors = cfg.guestbook ? await readVisitors(join(dirname(o.configPath), "data", "visitors.json")) : [];
  const avatars = o.offline ? {} : await fetchAvatars(visitors.slice(0, cfg.guestbook?.max ?? 0));
  const { assets: list, blocks } = plan(profile, gh.data, { visitors, avatars });
  const versions: Record<string, string> = {};
  for (const a of list) {
    for (const mode of ["dark", "light"] as const) {
      const svg = a.render(themes[mode]);
      versions[`${a.name}-${mode}.svg`] = hash(svg);
      await Bun.write(join(assets, assetFile(a.name, mode, versions)), svg);
    }
  }
  // Everything else is stale: older builds' hashed files, and assets no longer in the plan.
  const current = new Set(list.flatMap((a) => (["dark", "light"] as const).map((m) => assetFile(a.name, m, versions))));
  for (const f of await readdir(assets)) {
    if (!current.has(f) && !previous.has(f)) await rm(join(assets, f), { force: true });
  }

  const assetBase = o.assetBase ?? `https://raw.githubusercontent.com/${cfg.login}/${cfg.login}/main/assets/`;
  const footer = `Generated by <a href="https://github.com/wwelden/README-Builder">README-Builder</a> from <a href="profile.yaml">profile.yaml</a>`;
  const files = [readmePath];
  await Bun.write(files[0]!, renderReadme(blocks, { assetBase, versions, footer }));
  if (o.preview) {
    files.push(join(o.outDir, "preview.html"));
    await Bun.write(files[1]!, renderPreview(blocks, footer, versions));
  }
  log(`Wrote ${files.map((f) => relative(process.cwd(), f)).join(", ")} and ${Object.keys(versions).length} SVGs`);
  return { warnings: allWarnings, files };
}
