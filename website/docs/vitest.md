---
title: Vitest
---

# Vitest

`@given-js/vitest` is the Given.js plugin for [Vitest](https://vitest.dev/). This page explains how it
works with Vitest's hooks, fixtures and concurrent tests, and how the report shows retries, skipped
tests and failures.

To install it, see [Getting started](./getting-started.mdx?runner=vitest). Writing scenarios is
covered under [Narration](./narration/scenarios.mdx), and running several projects or shards under
[Projects & shards](./reports/projects-and-shards.mdx?runner=vitest).

## Runner and reporters

The plugin installs a runner and a reporter of its own. If your config names a runner, Given.js's
runner extends it. If you pass a `--reporter` flag, Given.js's reporter runs in addition to the one
you name.

## Hooks and fixtures

- **`beforeEach` hooks and `test.extend` fixtures:** a `Given` records in each test they run for.
- **`beforeAll` hooks:** a `Given` is recorded once and leads every scenario of its `describe` block,
  outermost block first.
- **`afterEach`, `afterAll`, `aroundEach`, `onTestFinished` and a fixture's teardown:** a step throws.

## Concurrent tests

Given.js records one test at a time per worker, so a concurrent scenario fails the run. Where
`describe.concurrent` or Vitest's `sequence.concurrent` makes it one, set `concurrent: false` on the
test, and on the `describe` blocks around it.

Concurrent tests without `scenario()` run as before. A step in the `beforeAll` hook of a concurrent
block records nothing and warns.

## What a report shows

- **Retries:** the last attempt.
- **`test.fails`:** an expected failure, or a failed scenario once the test passes.
- **`test.skip` and `test.todo`:** a skipped scenario.
- **A test left out by `vitest -t <pattern>`** is skipped too. Select test files instead when the
  report should show only some.
- **A failure in a hook alone** gives the status `error`: a `beforeEach` or `beforeAll` hook that failed
  before the body ran, or, where the body passed, an `expect.soft` in a hook before it or a failure in
  an `afterEach` hook or a fixture's teardown. This holds for a `test.fails` too.
- **A failure in a fixture's setup** counts as the body's, since Vitest sets a fixture up as part of
  the body, unless a `beforeEach` hook uses the fixture first.
