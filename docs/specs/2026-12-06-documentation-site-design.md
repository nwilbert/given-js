# Documentation Site — Design Spec

## Goal

A documentation site for Given.js, ready before the first release, published at
`https://nwilbert.github.io/given-js/`. The README has outgrown its role as the only user
documentation (228 lines, from installation to shards), and a release needs a place where each
version's documentation stays readable.

The site documents what Given.js does: writing scenarios in TypeScript and JavaScript, the Vitest
setup, glossaries, producing reports. What pytest-given does with a report (rendering it, delta
reports, citations, coverage) stays documented on
[pytest-given's site](https://nwilbert.github.io/pytest-given/), and the Given.js site links there.
This is the line the [integration design](2026-11-22-typescript-integration-design.md) draws
between the two projects.

**Non-goals:**

- Documenting pytest-given's report features a second time. A page explains how Given.js produces
  a report and links to pytest-given's page for reading it.
- Matching pytest-given's look. The site is a Docusaurus site with Docusaurus's own theme, lightly
  styled; AGENTS.md prefers the ecosystem's native solution over pytest-given's setup for tooling
  and docs.
- Generated API reference. pytest-given has none, and the authoring API is small enough for written
  pages. TypeDoc can come later.
- Pages for what is not built yet: stories, narration lint, Playwright. Each gets its page when its
  spec lands. Domain Storytelling gets its own page with stories; until then the Glossary page
  covers term kinds and links to pytest-given's Domain Storytelling page.
- A changelog page. Given.js has no `CHANGELOG.md` yet; the page comes with the first release.

**Anti-goals:** dependencies of the site reaching the library's lockfile or `pnpm check`, and a
deploy job holding a token that can push to the repository.

## Approaches

Docusaurus was chosen over VitePress, Starlight and Zensical (pytest-given's tool). Of the
JavaScript tools, only Docusaurus has versioning built in and mature, and versions are wanted soon.
VitePress, which Vitest's own docs use, would need versioning built by hand. Zensical would match
pytest-given's site but is a Python tool, and the docs should stay in the JavaScript ecosystem.

For the content, two ways were weighed:

- **A complete site of its own:** every relevant pytest-given page adapted, report features
  included. Readers never leave, but every report feature is documented twice and drifts when
  pytest-given changes it.
- **Split along the projects' line (chosen):** the site fully covers Given.js, adapting
  pytest-given's narration pages with TypeScript examples, and links to pytest-given for reading
  reports, delta reports and citations.

## Layout

```
website/
  pnpm-workspace.yaml    makes website/ a pnpm workspace of its own
  package.json           Docusaurus, React, exact pins, "packageManager" as at the root
  pnpm-lock.yaml         the site's own lockfile
  docusaurus.config.ts
  sidebars.ts
  docs/                  the pages, Markdown
  src/                   the home page and custom CSS
  static/                images; static/examples/ is rendered at build time and gitignored
```

The folder is `website/` because `docs/` already holds the specs. pnpm uses the nearest
`pnpm-workspace.yaml` above where it runs, so `pnpm install` inside `website/` writes
`website/pnpm-lock.yaml` and leaves the root workspace alone (checked with pnpm 12). The root
workspace's `packages:` globs (`packages/*`, `examples/*`) do not reach `website/`, so the root
`pnpm install`, `pnpm check` and `pnpm audit` never see the site's dependencies. The root
`pnpm-workspace.yaml`'s `catalog` and `overrides` do not carry over; the site's own file holds the
overrides its own tree needs.

The root ESLint config ignores `website/`: its TypeScript is outside the root `tsconfig.json`, and
type-checked rules would fail on it. Prettier formats `website/` with the root config like any other
folder; Docusaurus's output folders are gitignored, which Prettier respects.

## Docusaurus setup

- **Version:** the current stable Docusaurus 3, with the v4 behaviour turned on through its
  `future` flags, so the move to 4.0 stays small. Not the 4.0 canary builds.
- **TypeScript** for the config, the sidebars and any components.
- **Markdown:** `markdown: { format: 'detect' }`, so `.md` pages are read as CommonMark and only
  `.mdx` pages as MDX. TypeScript prose (`Promise<void>`, `{ name }` outside a code span) then
  cannot break the build. A page becomes `.mdx` only when it needs a component. Docusaurus 3
  still calls its CommonMark mode experimental, and some features may not work in it; a page that
  needs one becomes `.mdx` too.
- **Strict links:** broken links and broken Markdown links fail the build. That covers the site's
  own links only; links to pytest-given's site and GitHub stay unchecked.
- **Site URL:** `url: 'https://nwilbert.github.io'`, `baseUrl: '/given-js/'`.
- **Docs only:** the blog plugin is off.
- **Edit links** point at `website/` on GitHub's `main`.
- **Search:** none at first. Algolia DocSearch is free for open-source documentation and is applied
  for once the site is live; a local search plugin is the fallback if the application is refused.

## Versions

Docusaurus's docs versioning, with versions per minor release as pytest-given versions per
`major.minor`:

- **Until the first release** the site has one version, the current docs, labelled "Next", without
  a banner: Docusaurus's unreleased banner would link Next to itself. Once a version is cut,
  Next gets that banner by default. The navbar's version dropdown waits for the first release
  too, since it would offer Next alone.
- **At each minor release** the release process runs `pnpm docusaurus docs:version <major.minor>`,
  which copies the current docs into `website/versioned_docs/` and records the version in
  `website/versions.json`. It then rewrites the copy's links into the repository from
  `blob/main/` and `tree/main/` to the release's tag (`blob/v0.1.0/`), so an old version links to
  the code it describes, and commits the result. The newest release becomes the default version at
  `/given-js/docs/`, and "Next" moves to `/given-js/docs/next/`.
- **Patch releases** change the version's copy in `versioned_docs/` directly when their fix touches
  the docs.

The versioned copies are committed, which is how Docusaurus versions work. Old versions are kept
until a later decision prunes them.

Two things stay unversioned on purpose. The example reports are one page outside the versioned
docs and always show `main`'s examples (below). Links to pytest-given's site point at its `latest`
docs in every version, since a newer pytest-given still reads an older report, and pinning them
would add a third place for the pytest-given pin.

## Deploy

A new workflow, `docs.yml`, with two jobs:

- **build**, on every push to `main` and every pull request, with `contents: read` only:
  1. check out, set up pnpm, Node.js 24 and uv;
  2. render the example reports (below) into `website/static/examples/`;
  3. in `website/`: `pnpm install --frozen-lockfile`, `pnpm audit`, `pnpm build`;
  4. on `main`, upload `website/build/` with `actions/upload-pages-artifact`.
- **deploy**, on `main` only, after build: `actions/deploy-pages` with `pages: write` and
  `id-token: write` in the `github-pages` environment, in a concurrency group that never cancels a
  running deploy.

No job pushes to the repository: Pages is already set to deploy from GitHub Actions. Actions are
pinned to commit SHAs with the version in a comment, as in `ci.yml`.

A new advisory in the site's dependencies fails only this workflow, until the dependency is bumped
or, for one deep in Docusaurus's tree, overridden in `website/pnpm-workspace.yaml`
(`pnpm audit --fix` writes the override).

## Example reports

The examples page links each example's report, rendered as HTML, as pytest-given's
[Example reports](https://nwilbert.github.io/pytest-given/latest/examples/) page does. The docs build
renders them from the committed `examples/*/report.json`; no rendered copy is committed.

The page is `src/pages/examples`, outside the versioned docs, and says that it shows the examples
as they are on `main`. Docusaurus does not version `static/`, so a versioned examples page would
show `main`'s reports under an old version's name.

The page links each report as a plain file: Docusaurus's client-side router would otherwise take
the link for one of its own pages and show its 404. A `pathname://` link (or a plain `<a>` with the
base URL) opens the file itself, in a new tab as pytest-given's page does.

`scripts/render-examples.ts` already renders every example with the pinned pytest-given and throws
the output away. It gains an option to keep the HTML in a given directory, and the docs build runs
it with `website/static/examples/`. The pytest-given pin then stays in the two places AGENTS.md
names, and the docs job needs no root `pnpm install`, since the script needs only Node.js and uv.

## Pages

The sidebar, adapted from pytest-given's navigation. **Source** names what each page starts from.
The Example reports page (`src/pages/examples`, unversioned) is outside it, in the navbar: the
rendered examples, with links to their test files on GitHub.

| Section | Page | Source |
|---|---|---|
| | Home (`src/pages/index`) | README's pitch and first example; pytest-given's Home |
| | Getting started | README: Getting started |
| | AI agents | README: Agent skills; pytest-given: AI agents. The skills and reviewing what an agent wrote, at the top level as in pytest-given |
| Narration | Scenarios & steps | README: Writing scenarios; pytest-given: Scenarios & steps |
| | Step text & placeholders | README: substitutions, `fmt`, `literal`, helpers, title placeholders; pytest-given: Step text & placeholders |
| | Parameter tables | README: Parameter tables; pytest-given: Parametrized scenarios |
| | Attachments | README: `attach`; pytest-given: Attachments |
| | Glossary | README: Glossaries; pytest-given: Glossary; term kinds, linking pytest-given's Domain Storytelling page |
| Reports | Producing reports | README: output, `formats`, `GIVEN_OUTPUT`, `GIVEN_FORMATS`, `GIVEN_REPORT_COMMAND`, the warning about secrets in failures |
| | Projects & shards | README: Projects and shards |
| | Reading reports | short: what each report shows, linking pytest-given's HTML report, Markdown report, delta report and citations pages |
| Reference | Authoring API | every export a test uses: `Given`, `When`, `Then` and their `.helper`, `scenario(…)` and its options, `cases`, `named`, `fmt`, `literal`, `attach`, `glossary()` and its term kinds |
| | Plugin options | every option of `given({ … })` (`GivenOptions` in the adapter's `reporter.ts`), including `reportUrl` and `locale`, which the README leaves out |
| | `given` command | `given glossary`, `given skills install` and their options |
| | Coming from pytest-given | README's table |

Pages adapted from pytest-given keep its structure and explanations where Given.js behaves the
same, with TypeScript examples, Vitest in place of pytest, `test.for` and `cases(…)` in place of
parametrize, and Given.js's names. Where Given.js behaves differently, the page says what Given.js
does, not what pytest-given does. The canonical vocabulary is
[pytest-given's GLOSSARY.md](https://github.com/nwilbert/pytest-given/blob/main/GLOSSARY.md).

Links into the repository (examples, specs) are absolute GitHub URLs on `main`; cutting a version
rewrites them to the release's tag.

## README and package metadata

The README shrinks to pytest-given's shape: the pitch, the first example, a short quick start
(install, the plugin, rendering), the status, and a link to the site. Its other sections move to
the site. Both packages' `package.json` get `homepage` set to the site.

## AGENTS.md

AGENTS.md gains a short Documentation section: where the site lives, that it is a workspace of
its own (`pnpm install` and `pnpm start` inside `website/`), that `pnpm check` does not cover it and
`docs.yml` does, that pages are `.md` read as CommonMark unless they need MDX, and that a feature's
commit updates its page. Until a release workflow exists, the section also holds the release
step: `docs:version` and the rewrite of repository links to the tag.

## Outside this repository

pytest-given's site links to the Given.js site, from its Home page and its AI agents page, once the
site is live. That is a change in pytest-given.

## Left to the plan

- The home page's design beyond the pitch, the first example and links to Getting started and the
  examples.
- The site's colours and logo. Given.js has no logo; the site starts with its name as text.
- Whether the examples on the pages can be checked by tests, for example by importing them from
  files the type checker sees.
- The Renovate rules for `website/` once Renovate is installed.
