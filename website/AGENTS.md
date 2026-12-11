# The documentation site

The site at https://nwilbert.github.io/given-js/ is built with Docusaurus. Its design is
[docs/specs/2026-12-06-documentation-site-design.md](../docs/specs/2026-12-06-documentation-site-design.md).
Paths and commands here are relative to the repository root, as in the root
[AGENTS.md](../AGENTS.md).

- **A workspace of its own.** `website/pnpm-workspace.yaml` makes `website/` a pnpm workspace with
  its own lockfile, so the root workspace, `pnpm check` and its `pnpm audit` never see the site's
  dependencies. Run its commands with `pnpm --dir website <command>` (`install`, `start`, `build`,
  `typecheck`, `audit`). The `docs.yml` workflow typechecks, audits and builds it on every push
  and pull request, and deploys it from `main` to GitHub Pages. ESLint ignores `website/`;
  Prettier formats it.
- **Pages are Markdown** under `website/docs/`, read as CommonMark (`markdown.format: 'detect'`), so
  `<` and `{` in prose can't break the build. A page becomes `.mdx` only when it needs a component.
  Inline code that is a statement or an expression starts with `#!ts ` (or `#!py `), as in
  ``#!ts When`I pay ${euros} €`;``, and is highlighted like a code block
  (`website/src/theme/CodeInline.tsx`); a bare name, a signature and a heading's code stay plain.
  Broken links fail the build; links to GitHub and pytest-given's site are not checked.
- **Given.js documents what it does** and links to pytest-given's pages for reading reports, delta
  reports and citations, on its `latest` docs. Links into this repository are absolute GitHub URLs
  on `main`.
- **Example reports.** `node scripts/render-examples.ts --html website/static/examples` runs each
  example and renders its report for the unversioned examples page. The docs build runs it, and the
  output is gitignored. Until it has run, the report links 404 under `start`. Under
  `docusaurus serve` they redirect off the base URL, a quirk of its local server only: GitHub Pages
  serves the files.
- **The report screenshot.** `website/static/img/report-screenshot-{light,dark}.png`, on the home
  page and the README, are captured by hand as pytest-given's are: the Hotel booking example's
  rendered report at a 1120×588 viewport and device scale 2, with _Cancelling a paid booking refunds
  it and notifies the guest_ expanded, once per setting of the report's theme switch. Retake both
  when the report's look changes. The favicon is pytest-given's report logo, copied from its
  `src/pytest_given/report/templates/logo.svg`.
- **Versions.** Until the first release the site has one version, labelled Next, with neither a
  version dropdown nor a banner. The first release adds the dropdown to the navbar
  (`website/docusaurus.config.ts` says where). At each minor release, run
  `pnpm --dir website docusaurus docs:version <major.minor>`, then rewrite
  `https://github.com/nwilbert/given-js/blob/main/` and `…/tree/main/` to `blob/v<version>/` and
  `tree/v<version>/` in the new `website/versioned_docs/version-<major.minor>/`, leaving links into
  pytest-given on `main`, and commit both. A patch release edits that copy directly when its fix
  touches the docs.
