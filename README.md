# README-Builder

A GitHub profile README engine. You describe your profile in one YAML file. It draws the README
as hand-made SVG sections (dark and light) and fills in project details and contribution data
from GitHub. No service, no subscription, and every pixel is yours to change.

It runs [github.com/wwelden](https://github.com/wwelden). That profile's data lives in
[`wwelden/wwelden/profile.yaml`](https://github.com/wwelden/wwelden/blob/main/profile.yaml), and
an Action there rebuilds it with this engine.

## Using it

```sh
bun install
bun src/cli.ts build  --config path/to/profile.yaml --out path/to/profile-repo
bun src/cli.ts check  --config path/to/profile.yaml   # validate and show resolved projects
bun src/cli.ts schema                                  # JSON Schema for the profile file
```

| Flag | Meaning |
| --- | --- |
| `--offline` | Use the cached GitHub data in `data/github.json` next to the profile |
| `--preview` | Also write `preview.html` (dark and light side by side) |
| `--asset-base URL` | Image URL prefix; defaults to `raw.githubusercontent.com/<login>/<login>/main/assets/` |
| `--strict` | Exit non-zero on warnings (unreadable repos, projects without links) |

To develop against the example profile, run `bun run build` (it writes `dist/` and
`dist/preview.html`), then `bun test`.

## The profile file

The minimum for a project is a repo and a category:

```yaml
projects:
  - repo: wwelden/NewThing
    category: products
```

GitHub fills in the rest:

| Field | Default |
| --- | --- |
| `name` | Repo name, prettified (`Ascii-Renderer` → `Ascii Renderer`) |
| `summary` | Repo description, cut to one line |
| `lang` | Primary language (sets the star colour) |
| `stack` | Top languages plus topics |
| `links` | Homepage as "Live", plus "Repo" if the repo is public |

Any field you write wins. `tier: featured` gives a project a full card; the default `more` puts
it in the compact grid. Every project appears as a star in the galaxy, grouped by `category`.
Stats can use `{contributions}`, `{longestStreak}`, `{currentStreak}`, `{publicRepos}`,
`{followers}` and `{projects}`.

The schema is strict, so a typo like `teir:` fails with a message naming the field. The schema
is published at `schema/profile.schema.json` for editor autocompletion.

The build reads private repos only if its token can. In CI it can't, so give private projects an
explicit `name`, `lang`, `summary` and `links`.

## Sections

| Asset | What it shows |
| --- | --- |
| `hero` | Name, headline, status, avatar with orbit, stats |
| `galaxy` | Every project as a star, coloured by language, in constellations by category |
| `project-*` | One card per featured project, linked to its first link |
| `more` | Two-column grid of smaller projects |
| `sky` | The last year of contributions as a night sky, with streaks |
| `stack` | Skills, grouped |
| `rule-*` | Numbered section headings |

Section order lives in `plan()` in [`src/build.ts`](src/build.ts).

## GitHub data

One GraphQL request fetches the contribution calendar and facts for every listed repo. It needs a
token: `GITHUB_TOKEN` in Actions, or `gh auth token` locally. If the fetch fails, the build uses
the last good copy in `data/github.json`; if there is none, it drops the sky section and any stat
that needs live data rather than failing. A repo the token can't read is a warning, not an error.
