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
bun src/cli.ts check     --config path/to/profile.yaml   # validate and show resolved projects
bun src/cli.ts activity  --config path/to/profile.yaml   # recent repos vs. the profile (for the agent)
bun src/cli.ts guestbook --config path/to/profile.yaml   # turn open "✦ star" issues into visitors
bun src/cli.ts schema                                     # JSON Schema for the profile file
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

Any field you write wins. `tier: featured` gives a project a taller tile with its category and
longer description; the default `more` puts it under "Also built". Profile `links` become icon
buttons under the title card; the icon is inferred from the URL (LinkedIn, GitHub, a `.pdf` or
"Resume", `mailto:`, otherwise a globe), or set it with `icon:`. Set `galaxy: true` to add the
project galaxy, which draws every project as a star grouped by `category`.
Stats can use `{contributions}`, `{longestStreak}`, `{currentStreak}`, `{publicRepos}`,
`{followers}` and `{projects}`.

The schema is strict, so a typo like `teir:` fails with a message naming the field. The schema
is published at `schema/profile.schema.json` for editor autocompletion.

The build reads private repos only if its token can. In CI it can't, so give private projects an
explicit `name`, `lang`, `summary` and `links`.

## Sections

A README image can carry only one link, so anything that should be clickable on its own is its
own image.

| Asset | What it shows | Links to |
| --- | --- | --- |
| `hero` | Name, headline, status, avatar with orbit, stats | First profile link |
| `link-*` | One centred icon button per profile link | That link |
| `contributions` | The last year of contributions drawn like GitHub's graph, with a shimmer sweeping across the cells and streak stats below | Your repos, recently updated first |
| `galaxy` | Optional (`galaxy: true`): every project as a star in constellations by category | |
| `project-*` | Two-per-row tiles for featured projects, then one `<details>` drawer covering them all (notes, stack, links, last push) | The project's first link |
| `skill-*` | One pill per skill, in the Toolkit section | Your repos in that language, or a search of them |
| `more-*` | Two-per-row tiles for smaller projects | Each project |
| `guestbook` | Visitors who left a star, as an avatar constellation | A prefilled "✦ star" issue |
| `rule-*` | Numbered section headings | |

Section order lives in `plan()` in [`src/build.ts`](src/build.ts).

## Guestbook

With `guestbook:` in the profile, the README invites visitors to open a prefilled issue titled
"✦ star". `readme-builder guestbook` (run by a workflow on `issues: opened`) sweeps every open
signing issue, records the author's login in `data/visitors.json`, thanks them and closes the
issue. It shows logins and avatars only, never issue text, and skips bots and the owner.

## Organizations

`login` can be an organization. It gets its avatar and public repo count, but organizations have
no followers or contribution calendar, so the graph is left out and stats using `{contributions}`,
`{longestStreak}`, `{currentStreak}` or `{followers}` are hidden. GitHub shows an organization's
README from `profile/README.md` in its `.github` repo, so build into that folder and point the
images there:

```sh
ORG=your-org
bun src/cli.ts build --config profile/profile.yaml --out profile \
  --asset-base "https://raw.githubusercontent.com/$ORG/.github/main/profile/assets/"
```

## GitHub data

One GraphQL request fetches the avatar, the contribution calendar (users only) and facts for every
listed repo. It needs a
token: `GITHUB_TOKEN` in Actions, or `gh auth token` locally. If the fetch fails, the build uses
the last good copy in `data/github.json`; if there is none, it drops the contribution graph and any stat
that needs live data rather than failing. A repo the token can't read is a warning, not an error.
