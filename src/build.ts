import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { loadGithub } from "./github";
import { profile } from "./profile";
import { renderPreview, renderReadme, type Block } from "./readme";
import { card } from "./sections/card";
import { galaxy } from "./sections/galaxy";
import { hero } from "./sections/hero";
import { more } from "./sections/more";
import { rule } from "./sections/rule";
import { sky } from "./sections/sky";
import { stack } from "./sections/stack";
import { themes, type Theme } from "./theme";
import type { GithubData, Profile } from "./types";

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "dist");
const ASSETS = join(OUT, "assets");

interface Section {
  block: Block;
  render: (t: Theme) => string;
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** The README, top to bottom. Reorder or drop entries here to change the layout. */
export function plan(p: Profile, gh: GithubData | null): Section[] {
  const featured = p.projects.filter((x) => x.tier === "featured");
  const extra = p.projects.filter((x) => x.tier === "more");
  const sections: Section[] = [];
  let n = 0;
  const heading = (title: string, note?: string) => {
    n++;
    const num = n;
    sections.push({ block: { name: `rule-${num}`, alt: title, spaced: true }, render: (t) => rule(num, title, t, note) });
  };

  sections.push({
    block: { name: "hero", alt: `${p.name}: ${p.headline}`, links: p.links },
    render: (t) => hero(p, gh, t),
  });

  heading(p.sections.galaxy, `${p.projects.length} objects`);
  sections.push({
    block: { name: "galaxy", alt: `Project galaxy: ${p.projects.map((x) => x.name).join(", ")}` },
    render: (t) => galaxy(p, t),
  });

  heading(p.sections.featured, `${featured.length} projects`);
  featured.forEach((proj, i) => {
    const cat = p.categories.find((c) => c.id === proj.category);
    sections.push({
      block: {
        name: `project-${slug(proj.name)}`,
        alt: `${proj.name}: ${proj.description ?? proj.summary}`,
        href: proj.links[0]?.url,
        links: proj.links,
      },
      render: (t) => card(proj, i, cat, t),
    });
  });

  if (extra.length) {
    heading(p.sections.more);
    sections.push({
      block: {
        name: "more",
        alt: extra.map((x) => `${x.name}: ${x.summary}`).join(" "),
        links: extra.flatMap((x) => (x.links[0] ? [{ label: x.name, url: x.links[0].url }] : [])),
      },
      render: (t) => more(extra, t),
    });
  }

  if (gh) {
    heading(p.sections.sky);
    sections.push({
      block: { name: "sky", alt: `${gh.totalContributions} contributions in the last year` },
      render: (t) => sky(gh, t),
    });
  }

  heading(p.sections.skills);
  sections.push({
    block: { name: "stack", alt: p.skills.map((g) => `${g.group}: ${g.items.join(", ")}`).join(". ") },
    render: (t) => stack(p, t),
  });

  return sections;
}

async function hash(content: string): Promise<string> {
  const digest = new Bun.CryptoHasher("sha1").update(content).digest("hex");
  return digest.slice(0, 8);
}

async function main() {
  const offline = process.argv.includes("--offline");
  const assetBase =
    process.env.ASSET_BASE ?? `https://raw.githubusercontent.com/${profile.login}/${profile.login}/main/assets/`;

  const gh = await loadGithub(profile.login, { offline, cachePath: join(ROOT, "data", "github.json") });
  if (gh.warning) console.warn(`! GitHub data: ${gh.warning}`);
  console.log(`GitHub data: ${gh.source}${gh.data ? ` (fetched ${gh.data.fetchedAt})` : ", contribution section skipped"}`);

  await rm(OUT, { recursive: true, force: true });
  await mkdir(ASSETS, { recursive: true });

  const sections = plan(profile, gh.data);
  const versions: Record<string, string> = {};
  for (const s of sections) {
    for (const mode of ["dark", "light"] as const) {
      const file = `${s.block.name}-${mode}.svg`;
      const svg = s.render(themes[mode]);
      versions[file] = await hash(svg);
      await Bun.write(join(ASSETS, file), svg);
    }
  }

  const blocks = sections.map((s) => s.block);
  const footer = `Hand-drawn SVGs, generated from one profile file${gh.data ? ` · contributions as of ${gh.data.fetchedAt.slice(0, 10)}` : ""}`;
  await Bun.write(join(OUT, "README.md"), renderReadme(blocks, { assetBase, versions, footer }));
  await Bun.write(join(OUT, "preview.html"), renderPreview(blocks, footer));
  console.log(`Wrote dist/README.md, dist/preview.html and ${Object.keys(versions).length} SVGs to dist/assets/`);
}

if (import.meta.main) await main();
