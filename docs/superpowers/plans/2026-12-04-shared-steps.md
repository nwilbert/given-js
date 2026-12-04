# Phase 5: shared steps — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Given` steps in a `beforeAll` hook lead every scenario of the hook's block, and the
runtime checks of [Setup as `given` steps](../../specs/proposed/2026-11-22-typescript-integration-design.md#setup-as-given-steps)
hold: only `given` steps before the body, no step after it.

**Architecture:** Core's recorder gains a stage per test (setup, body, teardown) and a stack of
running blocks, each recording its `beforeAll` steps once. Given.js's runner tells Core when a
test's body starts and ends and when a block starts and ends; a test that starts takes its blocks'
steps as its first steps.

**Tech Stack:** TypeScript, Vitest 5.1 runner hooks (`onBeforeRunSuite`, `onAfterRunSuite`,
`runTask`, `onTaskFinished`).

**Spec:** [docs/specs/proposed/2026-11-22-typescript-integration-design.md](../../specs/proposed/2026-11-22-typescript-integration-design.md),
sections _Setup as `given` steps_ and _Spikes_ (3).

## Global Constraints

- Core imports no test runner; the runner calls Core.
- Removing Given.js is deleting lines: nothing here changes how a hook is written.
- A step that breaks a rule raises an `Error` whose message starts `Given.js:`, as the helper phase
  check does; a step that can record nothing warns once through `warnOnce`.
- Vitest, measured (spike for this plan): the file is a block (`onBeforeRunSuite(file)`, its
  `suite` undefined); a top-level `describe`'s `suite` is undefined, so its parent block is the
  file; `afterAll` hooks run before `onAfterRunSuite`; a skipped test still gets `onBeforeRunTask`.

## Review Focus

1. A `beforeAll` in the file itself, outside any `describe`: its steps lead every scenario of the file.
2. Nested blocks: outer block's steps first, then inner's, then `beforeEach`, then fixtures, then body.
3. A retried test: each attempt starts with the shared steps again, once.
4. `describe.concurrent` siblings: no shared step recorded for either, one warning, no crash.
5. A test without `scenario(…)` in a block with shared steps: still records nothing, no warning per test.

---

### Task 1: A test's stages

**Files:** `packages/core/src/recorder.ts`, `packages/core/src/index.ts`,
`packages/vitest/src/runner.ts`; tests `packages/core/test/recorder.test.ts`,
`packages/vitest/test/runner.test.ts` with fixture `packages/vitest/test/fixtures/runner/hooks.test.ts`.

**Produces:** `enterBody(): void` and `enterTeardown(): void` in Core, acting on the current
recorder. A recorder starts in setup.

- [ ] Tests first. Core: a `when` or `then` step in setup raises
      `Given.js: a when step before the test body ("…"), in a beforeEach hook. Setup narrates given steps only: Given\`…\`.`;
a `given`step in setup records; after`enterBody()`every phase records; after`enterTeardown()`a step raises`Given.js: a step after the test body ("…"), in an afterEach hook, a cleanup or a fixture's teardown. Narrate it in the body.`and so does`attach`. Runner fixture: a `When`in`beforeEach`fails its test with that message;
a`Given`in`afterEach`fails a passing test with the teardown message; a`When`in a`test.extend` fixture's setup records (unchecked, per the spec).
- [ ] Run them: they fail.
- [ ] Implement; the runner calls `enterBody()` at the top of `runTask` and `enterTeardown()` in
      `onTaskFinished`, for the attempt's own test only.
- [ ] `pnpm vitest run packages/core packages/vitest` passes; commit.

### Task 2: Shared steps

**Files:** `packages/core/src/recorder.ts`, `packages/core/src/steps.ts`,
`packages/core/src/index.ts`, `packages/vitest/src/runner.ts`; tests as Task 1, fixture
`packages/vitest/test/fixtures/runner/shared.test.ts`.

**Consumes:** Task 1's stages. **Produces:** `startBlock(id: string, parentId: string | null): void`
and `finishBlock(id: string): void` in Core.

- [ ] Tests first. Core:
  - a `Given` with no test current and a block in setup records into the block; a test started
    after it begins with those steps, then its own;
  - nested blocks lead outermost first; a block's steps lead only tests started inside it;
  - a block's setup ends when a child block or a test starts; a step after that with no test
    current raises `Given.js: a step in an afterAll hook ("…"), or one that outlived its test. Narrate setup in beforeAll or beforeEach, and checks in the test body.`;
  - a `when` step in a block's setup raises the setup message, naming a `beforeAll` hook;
  - a block starting while its parent is not the innermost marks it and the innermost as
    concurrent: neither leads with shared steps, and a step in either warns once
    `Given.js: steps in the beforeAll hook of a concurrent block record nothing; its hooks run at once with a sibling's.`;
  - with no block running, a step outside any test warns as today.
    Runner fixture (Review Focus 1–3, 5): a file-level `beforeAll` and a nested `describe`
    with its own `beforeAll`, a `beforeEach`, a retried test, a test without scenario, and a
    `describe.concurrent` pair (Review Focus 4) asserted through `stepTexts`.
- [ ] Run them: they fail.
- [ ] Implement. The runner calls `startBlock(suite.id, parentOf(suite))` before
      `super.onBeforeRunSuite` and `finishBlock(suite.id)` after `super.onAfterRunSuite`, with
      `parentOf(suite) = suite.suite?.id ?? (suite.file === suite ? null : suite.file.id)`.
- [ ] `pnpm vitest run packages/core packages/vitest` passes; commit.

### Task 3: The example and the docs

**Files:** `examples/coffeeshop/coffeeshop.test.ts` and its `report.json`, `README.md`, the spec's
Phases list.

- [ ] Add a `describe` block whose `beforeAll` narrates `Given` once and whose two scenarios run
      under it; regenerate the golden with `UPDATE_GOLDEN=1 pnpm test` and read the diff: both
      scenarios start with the shared step.
- [ ] README status names shared steps; the spec's Phases list marks 5 as done, as the Spikes do.
- [ ] `pnpm check` passes; commit.
