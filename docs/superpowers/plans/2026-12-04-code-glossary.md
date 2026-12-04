# Phase 3, part 2: code glossaries — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A suite declares its glossary in code, `export const pg = glossary();` and
`export const Guest = pg.actor('Guest', 'Person booking accommodation.');`, registers the module
with the plugin's `glossary: { module: 'tests/language.ts' }`, and the report carries its terms
with their kinds, definitions (definition refs resolved), sections, avoided words and source
locations.

**Architecture:** Core gains `glossary/code.ts`: `glossary()` returns a callable registry with
`actor`, `workObject`, `activity` and `section`, each returning the `TermHandle` that `term(name)`
gives, and records the term with the call site `captureCallSite` reads. `codeGlossary(exports,
root)` finds the one glossary among a module's exports and turns it into the report's `Glossary`.
The reporter loads the module itself through `vitest.import`, in the main process, as it reads a
Markdown glossary itself; a spike confirmed the call sites come back mapped to the source there.
Vitest never invalidates the main process's evaluated modules in watch mode, so the reporter
imports the module with a query that changes per run. Workers get no glossary for a code
glossary: its handles are its terms, so no step can name one it lacks.

**Spec:** `docs/specs/proposed/2026-11-22-typescript-integration-design.md` (Glossary and stories:
"A code glossary"). Authority for registration: pytest-given's `capture/glossary.py` and
`tests/unit/capture/test_glossary.py`.

## Global Constraints

As part 1's. Registration is idempotent for an exact repeat (kind, name, definition, section,
avoid) and refuses anything else; the first registration's source wins. A blank definition is
none. Avoid entries are trimmed, an empty one or a note alone refused, a repeat (by name keys)
dropped, and an avoided word naming any term of the glossary refused. One glossary per suite. No
`pg['Guest']` lookup: TypeScript reaches a term through its variable.

## Review Focus

1. **A module exporting no glossary, or two**: the run fails naming the module. → Task 2 test.
2. **The glossary module edited between two watch runs**: the second report has the new term. → Task 2 test.
3. **A definition ref to a term declared later**: resolved, since refs resolve at report time. → Task 1 test.
4. **Both `file` and `module` given**: refused at plugin start. → Task 2 test.
5. **A glossary module that throws on import**: the run fails with its message, no report. → Task 2 test.

---

### Task 1: The code glossary

**Files:** Create `packages/core/src/glossary/code.ts`; modify `glossary/read.ts` (export `resolvedDefinition`), `index.ts` (export `glossary`, `codeGlossary`, types `CodeGlossary`, `GlossarySection`); test `packages/core/test/glossary-code.test.ts`.

**Interfaces:**

- `glossary(): CodeGlossary`, where `CodeGlossary` is callable `(name, definition?, options?) => TermHandle` (kind settled later) and has `actor`, `workObject`, `activity` (same signature) and `section(name: string): GlossarySection` (callable and the three methods, no `section`). `options` is `{ avoid?: string[] }`.
- `codeGlossary(exports: Record<string, unknown>, module: string, root: string): Glossary` — the one exported `CodeGlossary` (marked `Symbol.for('given-js.glossary')`), terms in registration order, `source` relative to `root`, definitions resolved. No glossary: `Given.js: <module> exports no glossary(); export const pg = glossary();`. Two: `Given.js: <module> exports more than one glossary(); a suite has one.`

Messages (each a `GivenError`): `Given.js: term 'X' (id 'x') conflicts with its registration at <file:line>.`; `Given.js: derived id is empty for '€'; provide a name with at least one ASCII alphanumeric character.`; `Given.js: a glossary section needs a name.`; `Given.js: term 'Guest' has an empty avoid entry.`; `Given.js: avoid entry '(note)' has no avoided word.`; `Given.js: avoided word 'Customer' of term 'Guest' names term 'Customer'.`

- [ ] Failing tests, ported from pytest-given's `test_glossary.py`: kinds per method, handle reads its name and `.l`/`.s`/call forms; exact repeat returns and keeps the first source; any differing field conflicts; empty-id refusal; source captured at the call (this test file and line); blank definition is null; section carries its name, two sections of one name merge, name stripped, empty refused; avoid trimming, empty and note-alone refusals, repeats dropped, avoided word naming a term (either order) and its own name refused, two terms may avoid one word; `codeGlossary` none/two/one, definition ref to a later term resolved.
- [ ] FAIL; implement; PASS; commit `core: a glossary declared in code, with sections and avoided words, read into the report's terms`.

### Task 2: The plugin registers it

**Files:** Modify `packages/core/src/glossary/read.ts` (`GlossaryOptions` becomes `MarkdownGlossaryOptions | CodeGlossaryOptions`, the latter `{ module: string }`), `settings.ts` (a code glossary checks nothing in the worker), `packages/vitest/src/plugin.ts` (resolve `module` against the root, refuse `file` with `module`: `Given.js: given({ glossary }) takes a Markdown file or a code module, not both.`; send workers no glossary for a module), `reporter.ts` (`onTestRunEnd` async; a module glossary through `vitest.import(<absolute path>?given-js-run=<n>)` and `codeGlossary`; an import error fails the run with its message), CLI (a module glossary has nothing to generate: the existing message); tests in `packages/vitest/test/reporter.test.ts` with a fixture suite under `test/fixtures/code-glossary/`.

- [ ] Failing tests: report glossary from the module with sources; module without glossary fails the run; module that throws fails the run; `file` and `module` refused; watch: edit the module, `rerunFiles`, the new term is in the report.
- [ ] FAIL; implement; PASS; commit `vitest: the plugin's glossary option registers a module that declares the glossary in code`.

### Task 3: The hotel booking example

**Files:** Create `examples/hotel-booking/` (`language.ts`, `hotel-booking.test.ts`, `vitest.config.ts`, `package.json`, golden `report.json`), port of pytest-given's `examples/hotel-booking` without its stories (Phase 4): the glossary with its sections, `pg('redeems')` and `pg('loyalty points')`, the fixtures as `test.extend` fixtures narrating `Given`, every scenario. Add it to `golden.ts`'s examples. README and spec status.

- [ ] Write the example, `UPDATE_GOLDEN=1`, compare its glossary field by field with pytest-given's `hotel-booking-data.json` (kinds of `redeems` and `loyalty points` stay null until Phase 4; sources point at `language.ts`); `pnpm check`; commit `examples: the hotel booking glossary declared in code, stories to follow`.
