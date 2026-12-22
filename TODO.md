# TODO

## Now

## Next

- [ ] On or after 2026-12-25, raise `minimumReleaseAge` from 1440 (a day) to 10080 (7 days) in
      `pnpm-workspace.yaml` and `website/pnpm-workspace.yaml`, matching the `exclude-newer` of
      `packages/core/pytest-given/pytest-given.py`. `test:packed` copies the root's. Until then the
      lockfile holds entries younger than 7 days (the youngest, Playwright 1.66.1, from 2026-12-17),
      and pnpm refuses the frozen install: check that `pnpm install --frozen-lockfile` passes with
      10080 in both workspaces. In the same commit:
  - `npm_config_min_release_age` in `scripts/test-published.ts` to `'7'`, and its comment.
  - The `published` row of `docs/releasing.md`'s job table: "its dependencies 7 days old".
  - AGENTS.md's Dependencies rule: allow a `minimumReleaseAgeExclude` entry for a release that
    fixes a vulnerability, and have `test:packed` copy those entries too.

## Later

- [ ] Pin CI's Node.js. `actions/setup-node` installs the newest `'24'`, or `current` in the
      `check` matrix, when a job runs, with no release age and no hash recorded in the repository,
      the gap `.tool-versions` closes for uv. Pin exact versions at least 7 days old, and decide
      whether the `current` matrix entry should stay floating to catch a new Node.js early.
- [ ] Install CI's pnpm with a hash recorded in the repository. `pnpm/action-setup` checks only its
      own bootstrap pnpm against the lockfile it ships, then runs `pnpm self-update` to the
      `packageManager` version, which takes whatever npm serves, with no release age. It strips a
      `+sha512` hash from `packageManager`, and pnpm 12.30.1 ignores one too, even when it switches
      versions. Workaround: a local composite action that runs `npm ci` on a committed
      `package.json` and `package-lock.json` holding pnpm and its integrity, as the action does for
      its bootstrap, and puts that pnpm on the PATH in place of `pnpm/action-setup`. Drop this if
      the action or pnpm comes to check the `packageManager` hash.
- [ ] With every Docusaurus upgrade, which `pnpm deps:outdated` lists, remove all `overrides` and
      `audit.ignore` entries from `website/pnpm-workspace.yaml`, run `pnpm install` and
      `pnpm audit` there, and put back only what still fails. Docusaurus 4 no longer uses cheerio,
      so the parse5 override should go with it. Close this once both lists are empty.
