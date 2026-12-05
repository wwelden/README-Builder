# README-Builder

Generates my GitHub profile README as a set of hand-drawn SVG sections (dark and light), from one
data file plus live GitHub contribution data. Inspired by GitSkins' section-based READMEs, but the
content is curated instead of scraped, so it shows what I actually want highlighted.

```sh
bun install
bun run build          # fetch GitHub data, write dist/
bun run build:offline  # use the cached data in data/github.json
bun run preview        # build, then open dist/preview.html (dark and light side by side)
bun test
```

## Editing

Everything the README says is in [`src/profile.ts`](src/profile.ts): headline, stats, projects,
skills and section titles.

- `tier: "featured"` gives a project a full card; `"more"` puts it in the compact grid. Both show
  up as stars in the galaxy, grouped by `category`.
- The first entry in a project's `links` is where its card image points.
- Section order lives in `plan()` in [`src/build.ts`](src/build.ts).

## Sections

| Asset | What it shows |
| --- | --- |
| `hero` | Name, headline, status, avatar with orbit, stats (contributions are live) |
| `galaxy` | Every project as a star, coloured by language, in constellations by category |
| `project-*` | One card per featured project |
| `more` | Two-column grid of smaller projects |
| `sky` | The last year of contributions as a night sky, with streaks |
| `stack` | Skills, grouped |
| `rule-*` | Numbered section headings |

## Output

`dist/README.md` and `dist/assets/*.svg`, laid out like the `wwelden/wwelden` repo. Image URLs
point at `raw.githubusercontent.com/wwelden/wwelden/main/assets/` with a content hash for cache
busting; set `ASSET_BASE=assets/` to use relative paths instead.

## GitHub data

The contribution calendar comes from the GraphQL API, which needs a token. Locally the build uses
`gh auth token`; in CI it uses `PROFILE_TOKEN`. If the fetch fails, the build falls back to the
last good copy in `data/github.json`, and if there is none, it drops the sky section and the live
stat rather than failing.

## Publishing

`.github/workflows/publish.yml` rebuilds daily and on push, then copies the output into
`wwelden/wwelden`. It needs a `PROFILE_TOKEN` secret (fine-grained PAT, contents read/write on
`wwelden/wwelden`).
