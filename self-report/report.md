# Given.js Self-Report

## ✓ rule 2: a varying substitution whose expression is not a bare name
`packages/core/test/grouping-checks.test.ts > the rejected forms > rule 2: a varying substitution whose expression is not a bare name`

- **given** a «substitution» whose «source text» is order.total
- **given** its value varies across the «cases»
- **when** the «cases» «group»
- **then** the run fails, saying to bind it to a local and narrate that, since no column is named order.total

## ✓ a token naming no row key fails the run
`packages/core/test/grouping-title.test.ts > parseTitle > a token naming no row key fails the run`

- **given** a «parameterized scenario» whose only «row key» is euros
- **when** its «scenario title» holds the «title token» \$cents
- **then** the run fails, naming the token and the «row keys» there are
- **then** a «Boolean phrase» token naming no «row key» fails the run alike

## ✓ merges the cases into one scenario with a parameter table
`packages/core/test/grouping.test.ts > grouping a test.for > merges the cases into one scenario with a parameter table`

- **given** two «cases» of a «parameterized scenario» that pay 1 and 2 euros
- **when** the «report» is built from them
- **then** they «group» into one «scenario», whose «title token» names a column
- **then** each step's varying «substitution» names its column
- **then** its «parameter table» holds each «case» by its «case ID» and values

## ✓ a title declared twice in one block gets (2), with a warning
`packages/core/test/report-build.test.ts > buildReport > a title declared twice in one block gets (2), with a warning`

- **given** two «scenarios» declared with the «scenario title» "Buying a coffee" in one «block»
- **when** the «report» is built
- **then** the later one reports as "Buying a coffee (2)"
- **then** the run warns about the repeat

## ✓ colliding names take their tails, then their parents
`packages/core/test/report-slugs.test.ts > uniqueSlugs > colliding names take their tails, then their parents`

- **given** three «scenarios» whose titles fold to the «slug» cart/adds
- **given** two of them sit under web with the tails \[a\] and \[b\], and the third under api
- **when** each gets its «slug»
- **then** the two under web take their tails, and the third keeps cart/adds

## ✓ a term the glossary lacks fails the run
`packages/core/test/report-terms.test.ts > term refs in the report > a term the glossary lacks fails the run`

- **given** a «glossary» without the «term» Customer
- **given** a «step» whose «term ref» names Customer
- **when** the «report» is built
- **then** the run fails, saying the «glossary» does not have Customer

## ✓ writes the module
`packages/vitest/test/cli.test.ts > npx given glossary > writes the module`

- **given** a Vitest config whose «plugin» generates «term handles» from a «Markdown glossary»
- **when** the «given command» runs as given glossary
- **then** it writes the module, with a «term handle» for each «term»

## ✓ given report has pytest-given render the report
`packages/vitest/test/cli.test.ts > npx given report, citations and delta > given report has pytest-given render the report`

- **given** a «report» that Given.js wrote
- **when** the «given command» runs as given report, with options of pytest-given's
- **then** pytest-given's report command gets every argument as written

## ✓ fails the step that names a term it lacks
`packages/vitest/test/markdown-glossary.test.ts > a Markdown glossary > fails the step that names a term it lacks`

- **given** a «Markdown glossary» with the «term» Guest
- **when** a «step» names Guestt through term('Guestt')
- **then** that «step»'s test fails, saying the «glossary» has no such «term»

## ✓ a project without the plugin runs beside the one with it, which alone records
`packages/vitest/test/projects.test.ts > a project without the plugin runs beside the one with it, which alone records`

- **given** a config with two Vitest projects, the «plugin» in only one of them
- **when** vitest runs them both
- **then** the run passes, and the project with the «plugin» alone writes a «report»

## ✓ maps each outcome to a status
`packages/vitest/test/reporter.test.ts > the reporter > maps each outcome to a status`

- **given** «scenarios» that pass, fail, fail in a hook, are skipped, to do, or test.fails
- **when** the «reporter» has built the «report» of their run
- **then** each has the «status» pytest-given names: passed, failed, error, skipped or xfailed
- **then** a test.fails that passes is failed, and a todo or a skip with a note keeps its reason

## ✓ orders the scenarios by test file, whichever file finished first
`packages/vitest/test/reporter.test.ts > the reporter at the edges of a run > orders the scenarios by test file, whichever file finished first`

- **given** two test files, outcomes.test.ts and statuses.test.ts
- **when** Vitest hands them to the «reporter» with statuses.test.ts first
- **then** the «report» holds the «scenarios» of outcomes.test.ts first

## ✓ records nothing for a test without scenario
`packages/vitest/test/runner.test.ts > the runner > records nothing for a test without scenario`

- **given** a test with «step lines», but without scenario() among its options
- **when** the test runs
- **then** nothing is recorded for it, so it stays out of the «report»

## ✓ a failing afterEach after a passing body counts as a teardown error
`packages/vitest/test/runner.test.ts > the runner > a failing afterEach after a passing body counts as a teardown error`

- **given** a «scenario» whose body passes, and whose afterEach hook throws
- **when** the test runs
- **then** the failure is recorded as its teardown's, after a body that started and passed

## ✓ an error in the body drops the then of a When…Then
`packages/vitest/test/runner.test.ts > the runner > an error in the body drops the then of a When…Then`

- **given** a «scenario» whose «when_then» wraps a purchase that throws
- **when** the test runs
- **then** only its when is recorded, and the error counts as the body's

## ✓ a beforeAll in the file leads its scenarios
`packages/vitest/test/runner.test.ts > hooks and blocks > shared steps > a beforeAll in the file leads its scenarios`

- **given** a beforeAll at a test file's top level that records "a coffee machine"
- **when** a «scenario» in that file runs
- **then** its «steps» start with that «shared step», before its own

## ✓ merged shards write the report an unsharded run writes
`packages/vitest/test/shards.test.ts > sharded runs > merged shards write the report an unsharded run writes`

- **given** a suite of two «scenarios» run as two shards, each writing a blob
- **when** vitest --merge-reports merges the blobs
- **then** it writes the «report» an unsharded run of the suite writes
