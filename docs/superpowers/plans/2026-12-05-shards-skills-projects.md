# Shards, Skills and Projects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish Phase 6, the design's last: one Vitest project per run, merged shards writing one
report, and the authoring and reviewing skills installed by `npx given skills install`.

**Architecture:** The plugin refuses a run with several selected projects and the reporter writes a
project's report into a subdirectory named after it. The reporter writes nothing in a shard, so
`vitest --merge-reports` builds the one report from every shard's blob. The skills are Markdown
files shipped in `@given-js/vitest`, mirrored into a project by a new `given skills` command.

**Tech Stack:** TypeScript (erasable syntax, ESM), Vitest 5.1 (`configureVitest`, `--project`,
`--shard`, blob reporter, `--merge-reports`), Node's `fs`.

**Spec:** [docs/specs/proposed/2026-11-22-typescript-integration-design.md](../../specs/proposed/2026-11-22-typescript-integration-design.md),
sections Shards, Skills, Open questions (Vitest projects) and Phases 6.

## Global Constraints

- Removing Given.js from a test is deleting lines: nothing here touches test code.
- Paths in a report are POSIX and relative to the project root; paths printed by the CLI are
  relative to the working directory, through Core's `relPath`.
- Exit codes of `given`: 0 done or in sync, 1 a check found drift, 2 usage or another error.
- Every package `src/` imports is declared in its own `package.json`.
- Doc comments only for what the code cannot say. Step-down order. TDD.
- Commit messages single-line, no co-author trailers. `pnpm check` before every commit.
- When the spec's implementation lands, `git mv` it into `docs/specs/` in the same commit and fix
  its relative links.

## Decisions (the user's, 2026-12-05)

- **Projects:** one project per run. With several selected projects (none named, or several
  through `--project`), the run fails at startup and says to pick one with
  `vitest --project <name>`. A config that defines `test.projects` writes its report to
  `<output>/<project>/report.json`; one without writes `<output>/report.json`.
- **`npx given glossary`** gets no `--project`: with projects, `--config` names the config that
  holds the `given()` plugin, as it does today.

## Review Focus

1. A project name that is no valid directory name (a space, a slash, `browser (chromium)`): the
   report still lands in one subdirectory under the output, never outside it.
2. `--merge-reports` with the plugin: Given.js's reporter runs once, and the merged report equals
   an unsharded run's, shared steps, rows and outcomes included.
3. A shard with `GIVEN_OUTPUT` set writes no `report.json` and no rendered format.
4. `skills install` copies bytes unchanged (no CRLF conversion on Windows) and prints POSIX paths.
5. `skills install` never reads or writes a sibling skill directory in `--dest`, a stale file inside
   a bundled skill directory is removed, and `--check` writes nothing.

---

### Task 1: One project per run

**Files:**

- Create: `packages/vitest/src/projects.ts`
- Modify: `packages/vitest/src/plugin.ts` (`configureVitest`), `packages/vitest/src/reporter.ts`
  (`onTestRunEnd`)
- Create: `packages/vitest/test/fixtures/projects/vitest.config.ts`, `unit.test.ts`,
  `browserish.test.ts` (two inline projects, `extends: true`, the plugin in the root config)
- Test: `packages/vitest/test/projects.test.ts`
- Modify: the spec's Open questions entry on Vitest projects becomes a decision (a `### Projects`
  section after `### Shards`), and its `GIVEN_*` lead stays as the route to several projects per
  run.

**Interfaces:**

- Produces: `oneProjectError(names: string[]): GivenError` and `projectDir(name: string): string`
  in `projects.ts`.

- [ ] **Step 1: Write the failing tests** in `projects.test.ts`, each starting Vitest on the
      fixture with `startVitest` (as `run-fixtures.ts` does, but with `config` set to the fixture's
      config and `GIVEN_OUTPUT` a temp directory):
  - `two projects without --project fail to start, naming both`: the start rejects with an error
    whose message is
    `Given.js: this config has the projects unit and browserish. Given.js records one project per run: pick one with vitest --project <name>.`
  - `--project picks one, whose report lands in a directory named after it`:
    `<output>/unit/report.json` exists, holds the scenarios of `unit.test.ts` only, and
    `<output>/report.json` does not exist.
  - `projectDir` unit cases: `projectDir('unit')` is `'unit'`, `projectDir('browser (chromium)')`
    is `'browser-chromium-'`, `projectDir('a/b')` and `projectDir('..')` stay inside the output
    (`'a-b'`, `'-'`).
  - `oneProjectError(['a', 'b', 'c'])` names `the projects a, b and c`.
- [ ] **Step 2: Run** `pnpm vitest run packages/vitest/test/projects.test.ts`. Expected: FAIL
      (module `projects.ts` missing).
- [ ] **Step 3: Implement.** `projectDir` replaces each run of characters outside `[A-Za-z0-9_-]`
      with `-` (so `.` too, which keeps `..` out). In `configureVitest`, throw `oneProjectError` when
      `vitest.projects.length > 1` (Vitest has already dropped projects `--project` filtered out). In
      the reporter, the output directory is `resolve(config.root, output, projectDir(name))` when
      `config.projects` is non-empty, `name` being `vitest.projects[0].name`.
- [ ] **Step 4: Run** the test file, then `pnpm test`. Expected: PASS, golden reports unchanged.
- [ ] **Step 5: Commit** with the spec's decision: `vitest: one project per run, its report in a
directory named after it`.

### Task 2: Merged shards

**Files:**

- Modify: `packages/vitest/src/reporter.ts` (`onTestRunEnd`)
- Create: `packages/vitest/test/fixtures/shards/vitest.config.ts`, `first.test.ts`,
  `second.test.ts` (between them: a `beforeAll` Given, a `test.for` with `cases`, a passing and a
  failing scenario, a test without scenario)
- Test: `packages/vitest/test/shards.test.ts`

**Interfaces:** none new.

- [ ] **Step 1: Write the failing tests**, running the Vitest CLI as `e2e.test.ts` does
      (`vitestBin`, `--conditions=@given-js/source`, `--configLoader native`):
  - `a shard writes no report`: `vitest run --shard=1/2 --reporter=blob --outputFile=<blobs>/1.json`
    with `GIVEN_OUTPUT=<out>` leaves `<out>` without `report.json`.
  - `merged shards write the report an unsharded run writes`: shards `1/2` and `2/2` into
    `<blobs>`, then `vitest --merge-reports <blobs> --reporter=dot` writes a report whose
    `normalized(…)` equals an unsharded run's of the same config, and passes `validateReport`.
- [ ] **Step 2: Run** `pnpm vitest run packages/vitest/test/shards.test.ts`. Expected: the first
      test FAILs (the shard writes a partial report).
- [ ] **Step 3: Implement.** `onTestRunEnd` returns before building when `vitest.config.shard` is
      set. If the merge run adds Given.js's reporter twice, or `configureVitest` does not run under
      `--merge-reports`, fix that here: the merge must go through the configured reporters once.
- [ ] **Step 4: Run** the test file, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit**: `vitest: a shard writes no report, and --merge-reports writes the one an
unsharded run would`.

### Task 3: `npx given skills install`

**Files:**

- Create: `packages/vitest/src/skills.ts`
- Modify: `packages/vitest/src/cli.ts` (a `skills install` command beside `glossary`, usage text),
  `packages/vitest/package.json` (`"files": ["dist", "skills"]`)
- Create: `packages/vitest/skills/given-js-authoring/SKILL.md` and
  `packages/vitest/skills/given-js-reviewing/SKILL.md` as stubs with front matter (Task 4 writes
  their text)
- Test: `packages/vitest/test/skills.test.ts`, `packages/vitest/test/cli.test.ts`,
  `packages/vitest/test/packed.test.ts`

**Interfaces:**

- Produces in `skills.ts`: `installSkills(source: string, dest: string): string[]` (one line per
  file written or removed: `wrote <path>`, `removed stale <path>`,
  `removed stale directory <path>`) and `checkSkills(source: string, dest: string): string[]`
  (`missing: <path>`, `differs: <path>`, `stale: <path>`, `stale: <path> (directory)`; empty when
  in sync). Paths absolute; the CLI prints them through `relPath`.
- `given skills install [--dest <dir>] [--check]`, `--dest` defaulting to `.claude/skills`. The
  bundled tree is `new URL('../skills/', import.meta.url)`, which both `src/cli.ts` and
  `dist/cli.js` resolve to the package's `skills/`.

- [ ] **Step 1: Write the failing tests** in `skills.test.ts` on temp directories with a source
      tree of two skills, one holding `references/x.md`, mirroring pytest-given's
      `tests/integration/test_cli_skills.py` behavior:
  - `writes every bundled file, creating directories`;
  - `overwrites a changed file and copies bytes unchanged` (a `\r\n` survives as is);
  - `removes a stale file and an emptied directory inside a bundled skill`;
  - `leaves a sibling skill directory alone`;
  - `check reports missing, differing and stale files and writes nothing`;
  - `check of a mirrored tree finds nothing`.
    In `cli.test.ts`: `skills install writes both bundled skills` (`--dest` a temp directory, exit 0,
    stdout lines `wrote …/given-js-authoring/SKILL.md` in POSIX form), `skills install --check
exits 1 on drift and 0 in sync`, and usage on `given skills` alone exits 2.
    In `packed.test.ts`: the packed package's `given skills install` writes both `SKILL.md` files.
- [ ] **Step 2: Run** `pnpm vitest run packages/vitest/test/skills.test.ts packages/vitest/test/cli.test.ts`.
      Expected: FAIL (`skills.ts` missing, unknown command).
- [ ] **Step 3: Implement** `skills.ts` (walk the source tree, compare `Buffer`s, collect stale
      entries only under the bundled skills' top directories, remove files before directories,
      children before parents) and the command in `cli.ts`. An `fs` error exits 2 with its message.
- [ ] **Step 4: Run** the tests, then `pnpm check` (it runs `test:packed`). Expected: PASS.
- [ ] **Step 5: Commit**: `vitest: npx given skills install mirrors the bundled skills into a
project`.

### Task 4: The skills' text, the docs, and the spec landing

**Files:**

- Write: `packages/vitest/skills/given-js-authoring/SKILL.md` with `references/scenarios.md`,
  `references/parameter-tables.md`, `references/glossaries.md`, `references/api.md`;
  `packages/vitest/skills/given-js-reviewing/SKILL.md` with the references it needs
- Test: `packages/vitest/test/skills-text.test.ts`
- Modify: `README.md` (projects, shards, skills), `AGENTS.md` (the `skills/` directory)
- Move: `git mv docs/specs/proposed/2026-11-22-typescript-integration-design.md docs/specs/`,
  fixing its links into `proposed/` and every link to it (README, AGENTS.md, plans, the other
  proposed specs)

**Interfaces:** none new.

- [ ] **Step 1: Write the failing test** `skills-text.test.ts`:
  - `each skill has front matter naming its directory and a description starting "Use when"`;
  - `the API reference names only what @given-js/vitest exports`: every backticked identifier in
    the export table of `references/api.md` is a key of `await import('../src/index.ts')`;
  - `every reference a SKILL.md links exists`.
- [ ] **Step 2: Run** it. Expected: FAIL (stubs lack descriptions and references).
- [ ] **Step 3: Write the skills.** Adapt pytest-given's authoring and reviewing skills
      (`src/pytest_given/.agents/skills/` in the pytest-given repository) to the TypeScript spellings
      the spec lists: step lines as tagged templates, `scenario(…)` on `test` and `test.for`, `cases`,
      `named`, phrases, `fmt`, `literal`, `attach`, `When.helper`, `Pg`, shared steps from
      `beforeAll`. State the rule the spellings serve: removing Given.js from a test is deleting lines.
      Drop stories, the lint and `--given-md-source`; the reviewer opens the test file at each
      scenario's `source`. Both point to pytest-given's navigating, citing and delta skills for the
      report, after saying how to write one (`output`). Each ends with the line that the files are
      installed by `npx given skills install` and overwritten on reinstall.
- [ ] **Step 4: Run** the test, then `pnpm check`. Expected: PASS.
- [ ] **Step 5: Docs and the spec.** README's Status and Using it name projects, shards and the
      skills; AGENTS.md's architecture lists `packages/vitest/skills/`. Mark Phase 6 done in the
      spec's text where it says what is open, then move the spec and fix the links. Run `pnpm check`.
- [ ] **Step 6: Commit**: `vitest: the authoring and reviewing skills; the TypeScript integration
design lands`.
