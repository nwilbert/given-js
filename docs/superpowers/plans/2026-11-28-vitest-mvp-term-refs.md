# Vitest MVP, part 2b: term refs and the Markdown glossary — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Step holes and title tokens name glossary terms through a hand-written `Pg` module of
`term(…)` handles; the reporter reads the Markdown glossary, resolves every term ref and
definition ref, and writes the report's glossary.

**Architecture:** Core gains `term(…)` handles (`.l`, `.s`, a call for another form), a captured
`term` part, a Markdown reader on markdown-it (ports of pytest-given's `markdown/blocks.py`,
`markdown/spans.py`, `capture/markdown_glossary.py`, `capture/file_glossary.py`,
`capture/definition_refs.py`), and resolution in `buildReport`. The plugin's `glossary` option
names the file; the generator and code glossaries are Phase 3, stories and kinds by inference
Phase 4.

**Tech Stack:** as before, plus markdown-it (pinned), the port of markdown-it-py.

**Spec:** `docs/specs/proposed/2026-11-22-typescript-integration-design.md` (Step text, Glossary
and stories, Phases: "Term refs through `Pg['Guest']` against a hand-written module, resolved
against the Markdown glossary"). Authority for parsing and IDs: pytest-given's modules above and
`model/text.py` (`derived_id`, `l_form`, `s_form`, `name_keys`).

## Global Constraints

As part 1's. Term IDs derive as pytest-given's `derived_id`: lowercase, each run of characters
other than ASCII letters and digits folded to `-`, trimmed; a name with none fails the run.

## Review Focus

1. **A term the glossary does not have** (a stale `Pg` entry): the step raises naming the term and the file when the worker knows the glossary; the run fails otherwise. → Task 3 tests.
2. **A glossary file that is missing or has no table**: the run fails with the file in the message, as pytest-given words it. → Task 2 tests.
3. **A definition whose bold span names no term**: stays literal text. → Task 2 test.
4. **`.l` and `.s` on acronyms and hyphenated names** (`LLM`, `E-Mail`, `Policy`): as pytest-given's `l_form`/`s_form`. → Task 1 tests.
5. **A term ref whose display varies across a `test.for`'s cases**: rule 4 fails the run. → Task 4 test.

---

### Task 1: Term handles and the text rules

**Files:** Create `packages/core/src/glossary/text.ts` (`derivedId`, `lForm`, `sForm`, `nameKey`, `nameKeys`), `packages/core/src/glossary/term.ts` (`term`, `isTerm`, `TermRef`); tests `packages/core/test/glossary-text.test.ts`, `glossary-term.test.ts`.

**Interfaces:** `term(name: string): TermHandle`, where `TermHandle` is callable (`Pg.Guest('Alice')` gives a `TermRef` reading `Alice`) and has `name`, `display` (the name), `.l`, `.s`; a `TermRef` has `name`, `display`, `.l`, `.s`. Marked with `Symbol.for('given-js.term')`. Port `l_form`/`s_form`/`name_keys`/`derived_id` exactly, with their docstring examples as tests (`LLM`, `Plan B`, `iPhone`, `E-Mail` for `l_form`; `class`→`classes`, `policy`→`policies`, `day`→`days`, `API`→`APIs` for `s_form`; `Markdown glossary`→`markdown-glossary`, `€`→null for `derivedId`).

- [ ] Steps 1–5: failing tests, FAIL, implement, PASS, commit `core: term handles with .l and .s, and pytest-given's text rules`.

### Task 2: The Markdown glossary

**Files:** Create `packages/core/src/glossary/markdown.ts` (blocks: headings, paragraphs with line numbers, GFM tables with row lines; bold spans with their offsets), `glossary/read.ts` (`readGlossary(options): Glossary` of report types, plus `resolveName(glossary, name): GlossaryTerm | null` by `nameKeys`); tests `glossary-read.test.ts` with fixtures copied from `../pytest-given/examples/table-glossary/GLOSSARY.md` and `paragraph-glossary/GLOSSARY.md`; add `markdown-it` to Core.

**Interfaces:** `interface GlossaryOptions { file: string; format: 'table' | 'paragraph'; termColumn?: string | number; definitionColumn?: string | number; kindColumn?: string | number; avoidColumn?: string | number }` (defaults 0 and 1); `readGlossary(options: GlossaryOptions, root: string): Glossary`. Each term: `id`, `kind` (Kind column through pytest-given's aliases, else null), `canonical`, `definition` (`{ text, parts }` with definition refs: a bold span of plain text naming a term by `nameKeys` becomes a `NarrationTermRef` whose display is the span's text; others stay literal), `source` (`relpath`, row line), `section` (nearest top-level heading, not the file's title), `avoid` (split on commas outside parentheses).

- [ ] Steps 1–5: tests against both example glossaries compared with the `glossary` of `../pytest-given/examples/table-glossary/table-glossary-data.json` and `paragraph-glossary-data.json` (terms, ids, definitions with refs, sections, avoid; `source.relpath` adjusted); a missing file → `glossary file not found: <path>.`; a file with no table → `found no Markdown pipe table in the glossary file…`; FAIL, implement, PASS, commit `core: read a Markdown glossary as pytest-given does`.

### Task 3: Term refs in steps and titles

**Files:** Modify `capture.ts` (part `{ kind: 'term'; name: string; display: string; expression: string | null }`), `steps.ts`, `grouping/title.ts` (`{@Term}`, `{@Term.l}`, `{@Term.s}`, `{@Term:other form}`), `report/build.ts` (a `glossary` in `BuildContext`; term parts → `NarrationTermRef`; plain and per-case titles read their term tokens too; the report's `glossary`), Vitest plugin and reporter (`glossary` option; `GIVEN_GLOSSARY` carries it to the workers as JSON with an absolute path), tests.

**Interfaces:** A term ref resolves by `resolveName`; one the glossary lacks raises in the step when `GIVEN_GLOSSARY` is set (`Given.js: Pg['Guestt'] names no term of GLOSSARY.md.`), and fails the run in the reporter otherwise. Without a configured glossary, a term ref fails the run: `Given.js: a step names the term 'Guest', but no glossary is configured: given({ glossary: { file: … } }).`

- [ ] Steps 1–5: failing tests (step part capture, `.l`/call forms, title tokens to parts, report glossary present, unknown-term failures), FAIL, implement, PASS, commit `term refs in steps and titles, resolved against the Markdown glossary`.

### Task 4: Rule 4 and the example

**Files:** Modify `grouping/templatize.ts`, `grouping/checks.ts` (rule 4: a term ref whose `term_id` or display varies across comparable cases fails the run, with the TypeScript fix ``When`${Pg.Customer} ${name} places an order` ``); create `examples/table-glossary/` (port of pytest-given's, with its `GLOSSARY.md`, a hand-written `pg.ts`, and a golden `report.json`), add it to the e2e table.

- [ ] Steps 1–5: rule-4 test, the example's golden written and read field by field against pytest-given's `table-glossary-data.json`, FAIL, implement, PASS, commit `examples: the table glossary, with term refs and rule 4`.
