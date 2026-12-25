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

- [ ] Propose to Vitest an API that hands a runner or reporter each `test.for` and `test.each`
      case's row, such as the row on the task. It would make `cases(…)` unnecessary.
- [ ] Record steps in Playwright's `beforeAll` hooks, which record nothing and warn today, since no
      public API names a hook's block. Source reading could find the `test.describe` around a step
      written in the hook itself, but not in a helper the hook calls.
- [ ] Share a conformance corpus with pytest-given: report JSON files its readers accept or refuse,
      published there, for every recorder to test against.
