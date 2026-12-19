# Given.js Self-Report

## ✓ reads a Playwright config through the Playwright adapter the project installs
`packages/core/test/command.test.ts > npx given glossary > reads a Playwright config through the Playwright adapter the project installs`

- **given** a project with both adapters, run through the «given command» of the Vitest one
- **given** only a Playwright config, whose «reporter» generates «term handles»
- **when** the «given command» runs as given glossary
- **then** it writes the module the «reporter» would, importing from the Playwright adapter

## ✓ passes over a config it finds that uses no Given.js, beside one that does
`packages/core/test/command.test.ts > npx given glossary > passes over a config it finds that uses no Given.js, beside one that does`

- **given** a project with both adapters, and a Vitest config without the «plugin»
- **given** a Playwright config whose «reporter» generates «term handles»
- **when** the «given command» runs as given glossary
- **then** it writes the module the «reporter» would

## ✓ refuses a runner's option where it reads no config of that runner
`packages/core/test/command.test.ts > npx given glossary > refuses a runner's option where it reads no config of that runner`

- **given** a project with both adapters, and only a Playwright config
- **when** the «given command» runs as given glossary with Vitest's --configLoader
- **then** it fails, naming the runner the option is for, and writes nothing

## ✓ given report has pytest-given render the report
`packages/core/test/command.test.ts > npx given report, citations and delta > given report has pytest-given render the report`

- **given** a «report» that Given.js wrote
- **when** the «given command» runs as given report, with options of pytest-given's
- **then** pytest-given's report command gets every argument as written

## ✓ rule 2: a varying substitution whose expression is not a bare name
`packages/core/test/grouping-checks.test.ts > the rejected forms > rule 2: a varying substitution whose expression is not a bare name`

- **given** a «substitution» whose «source text» is order.total
- **given** its value varies across the «cases»
- **when** the «cases» «group»
- **then** the run fails, saying to bind it to a local and narrate that, since no column is named order.total

## ✓ a token naming no row key fails the run
`packages/core/test/grouping-title.test.ts > a title with placeholders > a token naming no row key fails the run`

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

## ✓ a rule's severity overrides its default
`packages/core/test/lint-config.test.ts > severities > a rule's severity overrides its default`

- **given** a «lint rule» set to warn where its default «severity» is off
- **when** the lint option is read
- **then** the rule fires at warn, and the other rules keep their defaults

## ✓ an ignore entry that suppresses nothing is a stale-ignore error
`packages/core/test/lint-config.test.ts > ignore entries > an ignore entry that suppresses nothing is a stale-ignore error`

- **given** an ignore entry for «lint findings» of the dead-term rule
- **when** the «narration lint» finds nothing
- **then** the entry is itself an error «lint finding»

## ✓ a passed scenario without a When is missing a phase
`packages/core/test/lint-rules.test.ts > missing-phase > a passed scenario without a When is missing a phase`

- **given** a passed «scenario» whose «steps» have no When «phase»
- **when** the «narration lint» runs
- **then** a «lint finding» names the missing phase at the scenario's line

## ✓ a tag that derives a term id shadows the term
`packages/core/test/lint-rules.test.ts > tag-shadows-term > a tag that derives a term id shadows the term`

- **given** two «scenarios» with the «tag» "Glossary", which a «term» is named
- **when** the «narration lint» runs
- **then** one «lint finding» names the tag and counts its scenarios

## ✓ a term no title and no step refers to is dead
`packages/core/test/lint-rules.test.ts > dead-term > a term no title and no step refers to is dead`

- **given** a «glossary» of two «terms», one of which a «step» refers to
- **when** the «narration lint» runs with the dead-term rule on
- **then** the other «term» is a «lint finding» at its line in the glossary

## ✓ a bold span naming no term is an unresolved definition ref
`packages/core/test/lint-rules.test.ts > unresolved-definition-ref > a bold span naming no term is an unresolved definition ref`

- **given** a «term» whose definition bolds a name no «term» has
- **when** the «narration lint» runs
- **then** one «lint finding» names the span, where a «definition ref» resolves

## ✓ step text that uses an avoided word is reported at the step's line
`packages/core/test/lint-rules.test.ts > avoided-word > step text that uses an avoided word is reported at the step's line`

- **given** a «term» with the «avoided word» "client"
- **when** the «narration lint» runs over a «step» that says "Clients"
- **then** a «lint finding» points at the step's «call site»

## ✓ a title declared twice in one block gets (2), with a warning
`packages/core/test/report-build.test.ts > buildReport > a title declared twice in one block gets (2), with a warning`

- **given** two «scenarios» declared with the «scenario title» "Buying a coffee" in one «block»
- **when** the «report» is built
- **then** the later one reports as "Buying a coffee (2)"
- **then** the run warns about the repeat

## ✓ GIVEN_OUTPUT moves the report of one run away from the configured output
`packages/core/test/report-metadata.test.ts > requestedOutput > GIVEN_OUTPUT moves the report of one run away from the configured output`

- **given** a «reporter» whose output option is reports/given
- **given** a run with GIVEN_OUTPUT naming another directory
- **when** the «reporter» asks where the «report» goes
- **then** it goes into the directory GIVEN_OUTPUT names

## ✓ runs on the report it builds
`packages/core/test/report-publish.test.ts > the narration lint > runs on the report it builds`

- **given** a «scenario» with only a Given «step», and the lint on
- **when** the «report» is published
- **then** it holds the «lint finding» for the missing «phases»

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

## ✓ writes the module the Playwright reporter generates
`packages/playwright/test/command.test.ts > npx given glossary > writes the module the Playwright reporter generates`

- **given** a Playwright config whose «reporter» generates «term handles» from a «Markdown glossary»
- **when** the «given command» that @given-js/playwright installs runs as given glossary
- **then** it writes the module, with a «term handle» for each «term», imported from @given-js/playwright

## ✓ a step shows in Playwright's step tree, at its own line
`packages/playwright/test/e2e.test.ts > a run of the outcomes suite > a step shows in Playwright's step tree, at its own line`

- **given** a «scenario» with «steps» in a hook, a fixture, its body and a «helper»
- **when** Playwright runs it
- **then** its «step tree» holds every «step» in order, at its «call site», and nests the ones the «helper» ran

## ✓ fmt formats in the locale the reporter's options name
`packages/playwright/test/e2e.test.ts > a run of the outcomes suite > fmt formats in the locale the reporter's options name`

- **given** a «reporter» with the locale de-DE, and a «step» that formats a price with fmt
- **when** Playwright runs it
- **then** the «step» reads the price as de-DE writes it, though a «worker» formatted it

## ✓ a lint finding points at the line a worker recorded its step at
`packages/playwright/test/e2e.test.ts > a run of the outcomes suite > a lint finding points at the line a worker recorded its step at`

- **given** a «glossary» that avoids "client", and a «step» that says it
- **when** Playwright runs it with the «narration lint» on
- **then** the «lint finding» names the «step»'s line, which the «worker» kept

## ✓ the tests a loop declares are one scenario with a parameter table
`packages/playwright/test/e2e.test.ts > loops > the tests a loop declares are one scenario with a parameter table`

- **given** a loop that declares one test per «row», each with scenario({ row })
- **when** Playwright runs the tests
- **then** the «report» holds one «scenario», whose «parameter table» has a «case» per «row»

## ✓ a scenario that ran in several projects takes the project as its first parameter
`packages/playwright/test/e2e.test.ts > projects > a scenario that ran in several projects takes the project as its first parameter`

- **given** two «projects» that run one suite, after a setup «project»
- **when** Playwright runs them all
- **then** the setup's «scenario» ran in one «project», so it has no «parameter table»
- **then** the «parameter table» of every other «scenario» starts with the «project»

## ✓ a worker fixture's step is first in every scenario that uses it, however the workers share them
`packages/playwright/test/e2e.test.ts > projects > a worker fixture's step is first in every scenario that uses it, however the workers share them`

- **given** «scenarios» that use a fixture Playwright sets up once per «worker», directly, through a hook or through another fixture
- **when** it runs with --workers=1
- **then** each «scenario» narrates the fixture's «steps» before its own, in every «case»
- **then** a test whose function is declared in another file is warned of
- **when** it runs with --workers=4 --fully-parallel
- **then** each «scenario» narrates the fixture's «steps» before its own, in every «case»
- **then** a test whose function is declared in another file is warned of

## ✓ merged Playwright shards write the report an unsharded run writes
`packages/playwright/test/e2e.test.ts > shards > merged Playwright shards write the report an unsharded run writes`

- **given** a suite run as two shards, which split the tests of its loops
- **when** playwright merge-reports merges their blobs
- **then** it writes the «report» an unsharded run of the suite writes

## ✓ an error finding fails the run, and a merge by throwing
`packages/playwright/test/reporter.test.ts > the narration lint > an error finding fails the run, and a merge by throwing`

- **given** a passed «scenario» without «steps», and missing-phase set to error
- **when** the «reporter» ends the run, and a merge of shards
- **then** the run fails after the «report» is written, and the merge throws

## ✓ a when or then before the test body, and any step after it, is refused
`packages/playwright/test/results.test.ts > refusals > a when or then before the test body, and any step after it, is refused`

- **given** a test with a given and a when «step» in a beforeEach hook, and a then in an afterEach hook
- **when** the run ends
- **then** the when and the then are refused: setup narrates given «steps» only, and teardown none

## ✓ a scenario under Playwright's own test is refused
`packages/playwright/test/results.test.ts > refusals > a scenario under Playwright's own test is refused`

- **given** a «scenario» whose test comes from @playwright/test, so no «automatic fixture» recorded it
- **when** it passes
- **then** the run is refused, naming the import it needs

## ✓ writes the module
`packages/vitest/test/command.test.ts > npx given glossary > writes the module`

- **given** a Vitest config whose «plugin» generates «term handles» from a «Markdown glossary»
- **when** the «given command» runs as given glossary
- **then** it writes the module, with a «term handle» for each «term»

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

## ✓ an error finding fails the run after the report is written
`packages/vitest/test/reporter.test.ts > the narration lint > an error finding fails the run after the report is written`

- **given** a passed «scenario» without a When «step», and missing-phase set to error
- **when** the «reporter» ends the run
- **then** it prints the «lint finding», writes the «report» and fails the run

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
- **then** the «narration lint» runs on the merged «report»
