# Glossary

Canonical vocabulary for Given.js. Use these terms in code, docs, commit messages and conversation;
flag inconsistencies in review.

A concept that crosses the language boundary keeps the name pytest-given gives it, and its
[GLOSSARY.md](https://github.com/nwilbert/pytest-given/blob/main/GLOSSARY.md) stays the authority on
what it means. This file words those concepts for TypeScript, Vitest and Playwright Test, and adds the terms Given.js
has of its own. The report's concepts that Given.js only writes, and never renders, such as citations
and the delta report, are pytest-given's alone and stay in its glossary.

This glossary covers Given.js's own bounded context. The terms a _user's_ test suite adopts, such as
the coffee domain of `examples/coffeeshop/`, are a separate concern.

**Update rule:** rename or repurpose a term → update this file in the same commit.

## Test model

| Term | Meaning |
|---|---|
| Scenario | A test that narrates the rule it demonstrates, marked by `scenario()` among its test options. Tests without it stay out of the **report**. |
| Scenario title | The statement of the rule a **scenario** demonstrates: the test's own name. Its **substitutions** are **term handles**, or **row keys** in the title of a Playwright loop's test, and under Vitest a **title token** names a **row key**. |
| Title token | A `$name` in a **scenario title**, Vitest's own placeholder for a **row key**. A **parameter table** shows it as a placeholder. |
| Status | How a **scenario** or **case** came out: `passed`, `failed`, `error`, `skipped` or `xfailed`. `error` means the test could not reach a verdict, such as when a hook fails. `test.fails`, or Playwright's `test.fail`, is the expected failure, `xfailed` once it fails. |
| Step | A unit of narration in one **phase**, recorded by a **step line**. Steps have no **status** of their own: a failure belongs to the **scenario**, and to its **case** in a **parameter table**. |
| Step line | A statement of its own in a test body or hook that records a **step**: a tagged template (``Given`a printed receipt`;``) or a call with a plain string (`When('I buy a coffee')`). It returns nothing a test reads, so deleting it changes nothing else. |
| Phase | The category of a **step**: `given`, `when` or `then`. A step has exactly one phase. |
| Narration | The human-readable text of a **step** or a **scenario title**, which may mix plain text with values and **term refs**. |
| Substitution | A `${…}` in a **step line**'s tagged template, as ECMAScript names it: a value the **report** highlights. The template literal of a **scenario title** holds them too. Its **source text** names a **parameter table** column when it varies across **cases**. A **Boolean phrase**, `fmt(…)`, `literal(…)` and a **term handle** are substitutions too. |
| Boolean phrase | Either of the two texts that word a Boolean in a **step**, written as a conditional with two string literals in a **substitution**: `${served ? 'is served' : 'is refused'}`. A grouped step shows both phrases, and its **parameter table** keeps the Boolean. |
| when_then | A `when` and its `then` written as one **step line**, ``When`…`.Then`…`;``: the `when` records around the call and its check, and the `then` as its sibling once the `when` closes without an error. Used mainly for an expected error, so the action and its outcome stay distinct steps. |
| Helper | A function wrapped by `Given.helper`, `When.helper` or `Then.helper`, which records a **step** each time it is called, its text filled in from the arguments. |
| Shared step | A `given` **step** recorded in a `beforeAll` hook, which leads every **scenario** of its **block**. Playwright names no block, so there such a step records nothing. |
| Step tree | What Playwright shows of a test's steps in its own report. Each **step** of Given.js's appears in it, at its **call site**. |
| Block | A `describe` block, or a test file at its top level, as the **recorder** sees it: the scope of its `beforeAll` hooks' **shared steps**. |
| Tag | A free-form label on a **scenario**, from `scenario({ tags })`. A `/` nests it: `ticket/ABC-123` sits under `ticket`. |
| Attachment | A labeled piece of text, JSON or an image bound to the **step** being recorded, from `attach(label, content)`. An image lives in a file beside the **report**, which names it. |

## Parameterization

| Term | Meaning |
|---|---|
| Parameterized scenario | A **scenario** that runs once per **case**: a `test.for` under Vitest, and under Playwright a loop that declares one test per **row**, or a test that ran in several **projects**. Given.js **groups** the results. |
| Case | One row of a **parameterized scenario**: its **case ID**, its row, its **status**, any error and a skip reason. |
| Row | The object a **case** runs with: what `test.for` hands it, through `cases(…)`, or what a Playwright test names with `scenario({ row })`. An array row has no names, so it makes no columns. |
| Row key | A key of a **row**. A **substitution** that is a bare row key, or a **title token**, becomes a `param` column. |
| Project | One of the configurations a test runner runs tests under: a Vitest project, or a Playwright one such as a browser. A Vitest run records one project, and under Playwright it is the first column of a **scenario** that ran in more than one. |
| Case ID | A **case**'s ID, unique within its **parameter table**: the runner's own, or a custom one from `named('case-id', row)`. |
| Parameter table | The per-scenario table of **cases** and columns. A column is a `param` (a **row key**), a `derived` (a **substitution** that varies across cases without being a row key) or an `attachment` (an **attachment** whose content varies). |
| Group | Collapsing the **cases** of a **parameterized scenario** into one scenario carrying a **parameter table**. `scenario({ groupCases: false })` declines the merge, so each case lives on as a **per-case scenario**. |
| Per-case scenario | One **case** of a scenario that declined the **group**: it carries a **case ID** and no **parameter table**. |
| Templatize | Derive a grouped **step**'s text by comparing the **cases** that passed: what all of them share stays inline, and what varies points at a **parameter table** column. |

## Recording

| Term | Meaning |
|---|---|
| Source reading | Reading a test file's source at a **call site**, which gives a **substitution** its **source text**: what a template tag receives holds only the substitution's value. |
| Call site | The file, line and column a **step line**, `scenario()` or `cases(…)` was called from. The tests a Playwright loop declares share their `scenario()` call's. |
| Source text | A **substitution**'s expression as the test file writes it, such as `euros` or `order.total`. |
| Current test | The test whose **steps** a **step line** records into, which the **runner** sets around each test and hook, and the **automatic fixture** around a Playwright test. Scenarios cannot run concurrently, since each **worker** records one test at a time. |
| Recorder | What gathers one test's **steps** and **attachments**, or one **block**'s **shared steps**, in the **worker** it runs in. |
| Worker | The process or thread the test runner runs test files in, and its **recorders** with them. The **reporter** builds the **report** from what they recorded. |

## Packages

| Term | Meaning |
|---|---|
| Core | `@given-js/core`: the **step lines**, **source reading**, the **recorder**, grouping, the **glossary** and the **report** writer. It imports no test runner. |
| Adapter | A package that brings Given.js to one test runner, built on **Core**. `@given-js/vitest` and `@given-js/playwright` are the two. |
| Plugin | The Vite plugin `given(…)` from `@given-js/vitest/plugin`, which installs the **runner** and the **reporter** and takes the options. |
| Runner | Given.js's Vitest runner: Vitest's own, or one the project configured, with hooks that set the **current test**. |
| Automatic fixture | What `test` from `@given-js/playwright` adds to Playwright's own: a fixture every test gets, which sets the **current test** and records its **steps**. |
| Reporter | The reporter, of Vitest or Playwright, that builds the **report** from what the **workers** recorded, and writes it. |
| Base runner | A runner the project configured itself, which the **runner** extends instead of replacing. |
| Given command | `given`, the command each adapter installs, the same in both, for what Given.js does outside a test run: `given glossary` writes the module of **term handles** a run would generate, `given skills install` copies the agent skills into a project, and `given report`, `given citations` and `given delta` run pytest-given's commands of those names. |

## Report

| Term | Meaning |
|---|---|
| Report | The JSON document pytest-given's report schema v1 defines, which Given.js writes and pytest-given renders as HTML or Markdown. |
| Suite | Where a **scenario** sits: its test file's directories, the file name, then the title of each `describe` block around it. |
| Slug | What `#scenario=` addresses a **scenario** by in the HTML **report**, unique within the report (`hotel-booking/rebooking-restores-a-cancelled-booking`). |
| Shard | One part of a run that the test runner splits across machines (`--shard=1/2`), which writes a blob instead of a **report**. Merging the blobs writes the report the whole run would. |
| Golden report | An example's committed `report.json`, with placeholders for the time, the commit, durations and versions, against which the end-to-end test compares the example's run. |

## Glossary

| Term | Meaning |
|---|---|
| Glossary | The shared vocabulary a domain speaks in: its Ubiquitous Language. One per **report**. |
| Markdown glossary | A **glossary** read from a Markdown file, from its pipe tables or its **term paragraphs**. |
| Term paragraph | A **term** in a **Markdown glossary** written as one paragraph: `**Term**:`, its definition, and an optional `_Avoid_:` line. |
| Code glossary | A **glossary** a module declares with `glossary()` and exports. |
| Term | A **glossary** entry: an actor, a work object, an activity, or a term without a kind. Each carries a canonical name, an optional definition, an optional **glossary section** and any **avoided words**. |
| Glossary section | A named group of **terms**: the heading a **Markdown glossary** term sits under, or the `pg.section(…)` a **code glossary** declares it through. |
| Avoided word | A rejected synonym a **term** lists. |
| Term handle | What stands for a **term** in a **substitution**: from a **code glossary**, from `term('Name')`, or from the module Given.js generates from a **Markdown glossary**, which holds two for each **term**, each reading as its key is written: `terms.termRef` and `terms.TermRef`. It renders as a **term ref** in one of four forms: bare, `.l` (lowercased), `.s` (the **S-form**) or called (`terms.person('people')`). |
| S-form | A **term**'s name with the regular English -s ending, from the `.s` form of its **term handle**: *rooms*, *books*. |
| Term ref | An occurrence of a **term** in **narration** or in a definition. |
| Definition ref | A bold span in a **term**'s definition that names another term of the same **glossary**. The **report** renders it as a **term ref**. |

## Narration lint

| Term | Meaning |
|---|---|
| Narration lint | The pass, switched on by the `lint` option or `GIVEN_LINT`, that checks the built **report** and the **glossary** against the **lint rule** catalog. It enforces the structural subset of the narration conventions: it cannot check whether a **step**'s text is true. |
| Lint rule | One named check, carrying a default **severity**. |
| Lint finding | One **lint rule** firing on one subject: the rule, the **severity** it fired at, the subject, a file and line, and a message naming the offender. |
| Severity | A **lint rule**'s setting: `off`, `warn` or `error`. Only `error` fails the run, `warn` reports in the summary, and an `off` rule does not run, so a **lint finding** fires at `warn` or `error`. |
