# TypeScript Narration Lint — Design Spec

## Goal

Bring pytest-given's [narration lint](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-07-05-narration-lint-design.md)
to Given.js, under both adapters: the runtime rules, which read the built report and run in Core when
the report is built.

pytest-given runs every rule at the end of the test run, on the steps that ran, so it never has to
tell a step from other code without running it. TypeScript's tooling turns that around: the type
checker knows a step by its type, and an ESLint rule reports in the editor, before any run. So the
runtime keeps only what needs the report, and the rules that read a step's code are the
[ESLint plugin](proposed/2026-11-27-typescript-eslint-plugin-design.md)'s, a design of its own.

## The runtime rules

`missing-phase`, `tag-shadows-term`, `avoided-word`, `unresolved-definition-ref` and the opt-in
`dead-term`, with pytest-given's names, defaults and messages in TypeScript spellings. An `ignore`
entry that matches nothing is a `stale-ignore` finding, always an error.

**Configuration.** Each adapter takes a `lint` option, in the Vite plugin's options under Vitest
and in the reporter's under Playwright, which mirrors the `given_lint*` settings:

```ts
given({
  lint: {
    enabled: true,
    rules: { 'missing-phase': 'error', 'dead-term': 'warn' },
    ignore: ['missing-phase: test/kiosk.test.ts > refunds > *', 'dead-term: legacy-*'],
  },
});
```

- **`enabled`** is the switch, off by default, as `given_lint` is. `GIVEN_LINT=true` or
  `GIVEN_LINT=false` sets it for one run over the option, as `--given-lint` and `--no-given-lint`
  do, and as `GIVEN_OUTPUT` sets the output. Core resolves both, as it resolves the other settings
  that mean the same in every adapter.
- **`rules`** maps a rule to `off`, `warn` or `error`, as `given_lint_rules` does with its
  `rule-id=level` entries. An unknown rule or level fails the run before any test runs.
- **`ignore`** holds globs, each optionally scoped to one rule with a `rule-id:` prefix, as
  `given_lint_ignore` does. A scenario's finding matches its scenario ID (`path > describe >
  title`), a case's finding its case's `node_id`, whose brackets match the case and are no glob
  class. A `tag-shadows-term` finding matches the tag, and a `dead-term` or
  `unresolved-definition-ref` finding the term's id.

**When off, the lint costs nothing and changes nothing**: no call site is kept, no rule runs, and
the report is the same whether the lint ran or not, as pytest-given requires.

**Where it runs.** The rules live in a `lint/` folder of Core, on `markdown/` and `glossary/`, and
`report/` runs them in `publishReport` on the report it has built, so each adapter's reporter gets
the findings from the call it already makes. A sharded run lints once, in the merge
(`vitest --merge-reports`, Playwright's `merge-reports`), and never in a shard. As in pytest-given, the lint is for whole runs: under a
filter or a single shard's report, an entry for a scenario that did not run is stale.

**Findings** print in one summary at the end of the run, one line each, errors first, and a run
with none prints that it has none, so a clean run reads apart from one with the lint off. An
`error` finding fails the run after the report is written, as pytest-given's `--given-lint` does,
the way each reporter already fails a refused run: the Vitest reporter sets `process.exitCode`,
and the Playwright reporter returns the status `failed`, or throws once it has printed under
`merge-reports`, which ignores the status.

**Call sites.** A finding points at a step's call site, which source reading already finds, so
the recorder keeps it with each step while the lint is on, as pytest-given keeps
`CapturedStep.source`, and the adapter carries it to the reporter beside the step. It never goes
into the report.

**The self-report** runs with the lint on, as pytest-given's does.
