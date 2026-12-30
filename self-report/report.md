# Given.js Self-Report

## ✓ `given glossary` reads a Playwright config through the Playwright adapter the project installs
`packages/core/test/command.test.ts > npx given glossary > `given glossary` reads a Playwright config through the Playwright adapter the project installs`

- **given** a project with both adapters, whose only config is Playwright's and generates «term handles»
- **when** the «given command» of the Vitest adapter runs as `given glossary`
- **then** it writes the module the «reporter» would, importing from the Playwright adapter

## ✓ `given glossary` passes over a config that uses no Given.js, beside one that does
`packages/core/test/command.test.ts > npx given glossary > `given glossary` passes over a config that uses no Given.js, beside one that does`

- **given** a Vitest config without the «plugin», beside a Playwright config that generates «term handles»
- **when** the «given command» runs as `given glossary`
- **then** it writes the module the «reporter» would

## ✓ `given glossary` refuses a runner's option where it reads no config of that runner
`packages/core/test/command.test.ts > npx given glossary > `given glossary` refuses a runner's option where it reads no config of that runner`

- **given** a project with both adapters, and only a Playwright config
- **when** the «given command» runs as `given glossary` with Vitest's `--configLoader`
- **then** it fails, naming the runner the option is for, and writes nothing

## ✓ `given skills install` copies the bundled skills into `.claude/skills`
`packages/core/test/command.test.ts > npx given skills install > `given skills install` copies the bundled skills into `.claude/skills``

- **given** a project without the bundled skills
- **when** the «given command» runs as `given skills install`
- **then** it writes each bundled skill into `.claude/skills`

## ✓ The «given command» hands {command} to pytest-given with every argument as written · 3 cases
`packages/core/test/command.test.ts > npx given report, citations and delta > The given command hands $command to pytest-given with every argument as written`

- **given** a pytest-given that writes out the arguments it gets
- **when** the «given command» runs as given {command}, with arguments for pytest-given
- **then** pytest-given's command of that name gets every argument as written

| command |
|---|
| report |
| citations |
| delta |

## ✓ A term may be declared before the team has settled its kind
`packages/core/test/glossary-code.test.ts > glossary() > A term may be declared before the team has settled its kind`

- **given** a «code glossary» that declares "redeems" with `pg.term`
- **when** the «report» takes its «terms»
- **then** it holds the «term», without a kind

## ✓ A generated term handle reads as its key is written
`packages/core/test/glossary-generate.test.ts > syncGlossaryModule > A generated term handle reads as its key is written`

- **given** a «Markdown glossary» with the «term» Cancellation Policy
- **when** the module of «term handles» is generated and imported
- **then** `cancellationPolicy` reads cancellation policy, as in the middle of a sentence
- **then** `CancellationPolicy` reads Cancellation Policy, as the «glossary» spells it
- **then** both refer to the «term» Cancellation Policy

## ✓ A Markdown glossary reads each term paragraph as a term of its section
`packages/core/test/glossary-read.test.ts > readGlossary > A Markdown glossary reads each term paragraph as a term of its section`

- **given** a «Markdown glossary» of «term paragraphs» under the headings Lending, Penalties and Q\&A
- **when** it is read
- **then** each «term paragraph» is a «term», in the «glossary section» of its heading
- **then** each keeps its definition, its «definition refs» and its «avoided words»

## ✓ An avoid entry that is only a note fails the run
`packages/core/test/glossary-read.test.ts > avoided words > An avoid entry that is only a note fails the run`

- **given** a «Markdown glossary» whose «term» Guest avoids "Client, (legacy screens only)"
- **when** the «glossary» is read
- **then** the run fails, naming the entry and its line, which holds no «avoided word»

## ✓ A term handle reads its term lowercased with `.l` and in its S-form with `.s`
`packages/core/test/glossary-term.test.ts > term handles > A term handle reads its term lowercased with `.l` and in its S-form with `.s``

- **given** the «term handle» of the «term» Guest
- **when** a «step» names it as `.l`, `.s` and `.l.s`
- **then** they read guest, Guests and guests, the «S-form» adding the -s
- **then** each still refers to the «term» Guest

## ✓ A substitution that varies across cases must be a bare name
`packages/core/test/grouping-checks.test.ts > the rejected forms > A substitution that varies across cases must be a bare name`

- **given** a «substitution» whose «source text», `order.total`, varies across the «cases»
- **when** the «cases» «group»
- **then** the run fails, saying to bind it to a local and narrate that

## ✓ A title token that names no row key fails the run
`packages/core/test/grouping-title.test.ts > a title with placeholders > A title token that names no row key fails the run`

- **given** a «parameterized scenario» whose only «row key» is euros
- **when** its «scenario title», "Paying \$cents", is read
- **then** the run fails, naming the «title token» and the «row keys» there are

## ✓ The cases of a parameterized scenario group into one with a parameter table
`packages/core/test/grouping.test.ts > grouping a test.for > The cases of a parameterized scenario group into one with a parameter table`

- **given** two «cases» of a «parameterized scenario» that pay 1 and 2 euros
- **when** the «report» is built from them
- **then** they «group» into one «scenario», whose «title token» names a column
- **then** each step's varying «substitution» names its column
- **then** the placeholder of served keeps both its «Boolean phrases»
- **then** its «parameter table» holds each «case» by its «case ID» and values

## ✓ A failed case shows its own values and attachments in the parameter table
`packages/core/test/grouping.test.ts > a case that did not pass > A failed case shows its own values and attachments in the parameter table`

- **given** a passed «case» that costs 2 and a failed one that costs 9, each with its log
- **when** the «report» is built from them
- **then** the price and the log each point at a column
- **then** each row holds what its «case» narrated and attached

## ✓ A lint rule's configured severity overrides its default
`packages/core/test/lint-config.test.ts > severities > A lint rule's configured severity overrides its default`

- **given** a «lint rule» set to warn where its default «severity» is off
- **when** the lint option is read
- **then** the rule runs at warn
- **then** every other rule keeps its default

## ✓ An ignore entry that suppresses nothing is a `stale-ignore` error
`packages/core/test/lint-config.test.ts > ignore entries > An ignore entry that suppresses nothing is a `stale-ignore` error`

- **given** an ignore entry for «lint findings» of the `dead-term` rule
- **when** the «narration lint» finds nothing
- **then** the entry is itself an error «lint finding»

## ✓ A passed scenario without a When is missing a phase
`packages/core/test/lint-rules.test.ts > missing-phase > A passed scenario without a When is missing a phase`

- **given** a passed «scenario» whose «steps» have no When «phase»
- **when** the «narration lint» runs
- **then** a «lint finding» names the missing phase at the scenario's line

## ✓ A tag that derives a term id shadows the term
`packages/core/test/lint-rules.test.ts > tag-shadows-term > A tag that derives a term id shadows the term`

- **given** two «scenarios» with the «tag» "Glossary", which a «term» is named
- **when** the «narration lint» runs
- **then** one «lint finding» names the tag and counts its scenarios

## ✓ A term no title and no step refers to is dead
`packages/core/test/lint-rules.test.ts > dead-term > A term no title and no step refers to is dead`

- **given** a «glossary» of two «terms», one of which a «step» refers to
- **when** the «narration lint» runs with the `dead-term` rule on
- **then** the other «term» is a «lint finding» at its line in the glossary

## ✓ A bold span naming no term is an unresolved definition ref
`packages/core/test/lint-rules.test.ts > unresolved-definition-ref > A bold span naming no term is an unresolved definition ref`

- **given** a «term» whose definition bolds Guest, a «term», and twice Gest, which no «term» is named
- **when** the «narration lint» runs
- **then** one «lint finding» names Gest, and none the «definition ref» to Guest

## ✓ Step text that uses an avoided word is reported at the step's line
`packages/core/test/lint-rules.test.ts > avoided-word > Step text that uses an avoided word is reported at the step's line`

- **given** a «term» with the «avoided word» "client"
- **when** the «narration lint» runs over a «step» that says "Clients"
- **then** a «lint finding» points at the step's «call site»

## ✓ A title declared twice in one block gets (2), with a warning
`packages/core/test/report-build.test.ts > buildReport > A title declared twice in one block gets (2), with a warning`

- **given** two «scenarios» declared with the «scenario title» "Buying a coffee" in one «block»
- **when** the «report» is built
- **then** the later one reports as "Buying a coffee (2)"
- **then** the run warns about the repeat

## ✓ A `test.for` that declines the group reports each case as a per-case scenario
`packages/core/test/report-build.test.ts > buildReport > A `test.for` that declines the group reports each case as a per-case scenario`

- **given** three «cases» of a «parameterized scenario» with `groupCases: false`, the last two with one «row»
- **when** the «report» is built
- **then** each «case» is a «per-case scenario» without a «parameter table», titled with its own values
- **then** each carries its «case ID», custom or the runner's, and a repeat takes (2)

## ✓ A step's attachment and substitutions reach the report with it
`packages/core/test/report-build.test.ts > buildReport > A step's attachment and substitutions reach the report with it`

- **given** a «scenario» whose when «step» carries the «attachment» State, and whose then «step» substitutes 2 euros
- **when** the «report» is built
- **then** the when «step» holds the «attachment», as JSON
- **then** the then «step» shows 2 as a value of its own, between its texts

## ✓ A failure shows the source of modules outside the project, and of no other file there
`packages/core/test/report-build.test.ts > A failure shows the source of modules outside the project, and of no other file there`

- **given** a failure whose stack names a module and a credentials file, both outside the project
- **when** the «reporter» builds the failure's frames
- **then** the module's frame has its source line
- **then** the credentials file's frame has its path and no source

## ✓ An attached image lands in a folder beside the report, which names it by path and hash
`packages/core/test/report-images.test.ts > An attached image lands in a folder beside the report, which names it by path and hash`

- **given** a «scenario» whose «step» carries an image as an «attachment»
- **when** the «report» is published
- **then** the «attachment» names the image's file and its SHA-256
- **then** the file holds the image

## ✓ Writing a report again removes the images it no longer names, and no other file
`packages/core/test/report-images.test.ts > Writing a report again removes the images it no longer names, and no other file`

- **given** a «report» with an image, in whose folder someone keeps files of their own
- **when** the next run attaches another image instead
- **then** the folder holds the new image, and the files that are no image of a «report»

## ✓ `GIVEN_OUTPUT` moves the report of one run away from the configured output
`packages/core/test/report-metadata.test.ts > requestedOutput > `GIVEN_OUTPUT` moves the report of one run away from the configured output`

- **given** a «reporter» whose output option is `reports/given`
- **given** a run with `GIVEN_OUTPUT` naming another directory
- **when** the «reporter» asks where the «report» goes
- **then** it goes into the directory `GIVEN_OUTPUT` names

## ✓ An unknown format in `GIVEN_FORMATS` is a warning
`packages/core/test/report-publish.test.ts > publishReport > An unknown format in `GIVEN_FORMATS` is a warning`

- **given** `GIVEN_FORMATS` set to pdf
- **when** the «report» is published
- **then** a warning names the format and those it may name
- **then** the «report» is written all the same

## ✓ The narration lint runs on the report it is published with
`packages/core/test/report-publish.test.ts > the narration lint > The narration lint runs on the report it is published with`

- **given** a «scenario» with only a Given «step», and the lint on
- **when** the «report» is published
- **then** it holds the «lint finding» for the missing «phases»

## ✓ `GIVEN_LINT` turns the narration lint on or off for one run, over the option · 2 cases
`packages/core/test/report-publish.test.ts > the narration lint > `GIVEN_LINT` turns the narration lint on or off for one run, over the option`

- **given** a «scenario» with only a Given «step», and the lint option {on / off}
- **given** `GIVEN_LINT` set to {GIVEN_LINT}
- **when** the «report» is published
- **then** the «narration lint» {runs / does not run}

| lintOption | GIVEN_LINT | runs |
|---|---|---|
| false | true | true |
| true | false | false |

## ✓ Colliding names take their tails, then their parents
`packages/core/test/report-slugs.test.ts > uniqueSlugs > Colliding names take their tails, then their parents`

- **given** three «scenarios» whose titles fold to the «slug» cart/adds
- **given** two of them sit under web, with the tails \[a\] and \[b\], and the third under api, with the tail \[a\]
- **when** each gets its «slug»
- **then** the tail \[b\] alone tells its «scenario» apart
- **then** the two with the tail \[a\] take their parents too

## ✓ A step's term refs resolve against the glossary, which the report carries
`packages/core/test/report-terms.test.ts > term refs in the report > A step's term refs resolve against the glossary, which the report carries`

- **given** a «glossary» with the «terms» Guest and Room
- **given** a «step» whose «term refs» name Guest, and Room as room
- **when** the «report» is built
- **then** the «report» carries the «glossary»
- **then** each «term ref» points at its «term», in the form the «step» wrote

## ✓ A term ref to a term the glossary lacks fails the run
`packages/core/test/report-terms.test.ts > term refs in the report > A term ref to a term the glossary lacks fails the run`

- **given** a «glossary» without the «term» Customer
- **given** a «step» whose «term ref» names Customer
- **when** the «report» is built
- **then** the run fails, saying the «glossary» does not have Customer

## ✓ A term handle in a scenario title is a term ref, and a constant is text
`packages/core/test/title-terms.test.ts > resolvedTitle > A term handle in a scenario title is a term ref, and a constant is text`

- **given** a «scenario title» that names the «term» Guest, a constant and the «term» Room
- **when** the «reporter» reads it beside the title the runner shows
- **then** the «term handles» are «term refs», and the constant is text

## ✓ `given glossary` writes the module of term handles a Playwright config generates
`packages/playwright/test/command.test.ts > npx given glossary > `given glossary` writes the module of term handles a Playwright config generates`

- **given** a Playwright config whose «reporter» generates «term handles» from a «Markdown glossary»
- **when** the «given command» that `@given-js/playwright` installs runs as `given glossary`
- **then** it writes the module, with a «term handle» for each «term», imported from `@given-js/playwright`

## ✓ A step shows in Playwright's step tree, at its own line
`packages/playwright/test/e2e.test.ts > a run of the outcomes suite > A step shows in Playwright's step tree, at its own line`

- **given** a «scenario» with «steps» in a hook, a fixture, a `test.step` and its body
- **when** Playwright runs it
- **then** its «step tree» holds every «step» in order, at its «call site», and nests the one in the `test.step` under it

## ✓ `fmt` formats in the locale the reporter's options name
`packages/playwright/test/e2e.test.ts > a run of the outcomes suite > `fmt` formats in the locale the reporter's options name`

- **given** a «reporter» with the locale de-DE, and a «step» that formats a price with `fmt`
- **when** Playwright runs it
- **then** the «step» reads the price as de-DE writes it, though a «worker» formatted it

## ✓ A lint finding points at the line a worker recorded its step at
`packages/playwright/test/e2e.test.ts > a run of the outcomes suite > A lint finding points at the line a worker recorded its step at`

- **given** a «glossary» that avoids "client", and a «step» that says it
- **when** Playwright runs it with the «narration lint» on
- **then** the «lint finding» names the «step»'s line, which the «worker» kept

## ✓ The tests a loop declares are one scenario with a parameter table
`packages/playwright/test/e2e.test.ts > loops > The tests a loop declares are one scenario with a parameter table`

- **given** a loop that declares one test per «row», each with `scenario({ row })`
- **when** Playwright runs the tests
- **then** the «report» holds one «scenario», whose «parameter table» has a «case» per «row»

## ✓ A case whose setup failed joins the table of the others, even where it lacks one of their steps
`packages/playwright/test/e2e.test.ts > loops > A case whose setup failed joins the table of the others, even where it lacks one of their steps`

- **given** a «scenario» with two hooks, the first of which fails for one «row» before its «step»
- **when** Playwright runs it, and the second hook in spite of the failure
- **then** the «parameter table» shows that «case» as an error
- **then** the «scenario» shows every «step» of the «case» that passed

## ✓ A scenario that ran in several projects takes the project as its first parameter
`packages/playwright/test/e2e.test.ts > projects > A scenario that ran in several projects takes the project as its first parameter`

- **given** two «projects» that run one suite, after a setup «project»
- **when** Playwright runs them all
- **then** the setup's «scenario» ran in one «project», so it has no «parameter table»
- **then** the «parameter table» of every other «scenario» starts with the «project»

## ✓ A worker fixture's step is first in every scenario that uses it, however the workers share them
`packages/playwright/test/e2e.test.ts > projects > A worker fixture's step is first in every scenario that uses it, however the workers share them`

- **given** «scenarios» that use a fixture Playwright sets up once per «worker», directly, through a hook or through another fixture
- **when** it runs with --workers=1
- **then** each «scenario» narrates the fixture's «steps» before its own, in every «case»
- **then** so does one whose setup failed softly, since its body ran
- **then** a test whose function is declared in another file is warned of
- **when** it runs with --workers=4 --fully-parallel
- **then** each «scenario» narrates the fixture's «steps» before its own, in every «case»
- **then** so does one whose setup failed softly, since its body ran
- **then** a test whose function is declared in another file is warned of

## ✓ Merged Playwright shards write the report an unsharded run writes
`packages/playwright/test/e2e.test.ts > shards > Merged Playwright shards write the report an unsharded run writes`

- **given** a suite run as two «shards», which split the tests of its loops
- **when** `playwright merge-reports` merges their blobs
- **then** it writes the «report» an unsharded run of the suite writes

## ✓ Images reach the report of merged Playwright shards as they reach that of one run
`packages/playwright/test/e2e.test.ts > shards > Images reach the report of merged Playwright shards as they reach that of one run`

- **given** a suite whose tests attach images, one of them in a fixture set up once per «worker»
- **given** two «shards» of it, each writing a blob
- **when** `playwright merge-reports` merges the blobs
- **then** the «report» and the images beside it are those of an unsharded run
- **then** each test that uses the fixture shows its image
- **then** a retried test shows the image of its last attempt alone

## ✓ An error finding fails the Playwright run, and a merge by throwing
`packages/playwright/test/reporter.test.ts > the narration lint > An error finding fails the Playwright run, and a merge by throwing`

- **given** a passed «scenario» without «steps», and `missing-phase` set to error
- **when** the «reporter» ends the run, and a merge of «shards»
- **then** the run fails
- **then** the «report» is still written
- **then** the merge throws, saying the lint found errors

## ✓ A when or a then before the test body, and any step after it, is refused
`packages/playwright/test/results.test.ts > refusals > A when or a then before the test body, and any step after it, is refused`

- **given** a test with a given and a when «step» in a beforeEach hook, and a then in an afterEach hook
- **when** the run ends
- **then** the when and the then are refused: setup narrates given «steps» only, and teardown none

## ✓ A scenario under Playwright's own `test` is refused
`packages/playwright/test/results.test.ts > refusals > A scenario under Playwright's own `test` is refused`

- **given** a «scenario» whose test comes from `@playwright/test`, so no «automatic fixture» recorded it
- **when** it passes
- **then** the run is refused, naming the import it needs

## ✓ One tag needs no list
`packages/playwright/test/scenario.test.ts > scenario(…) > One tag needs no list`

- **given** a «scenario» whose `tags` are one string
- **when** its test is declared
- **then** the «scenario» has that one «tag»

## ✓ A code glossary is in the report, with its kinds, definitions, sections and sources
`packages/vitest/test/code-glossary.test.ts > a code glossary > A code glossary is in the report, with its kinds, definitions, sections and sources`

- **given** a «code glossary» declaring the actor Guest, and the work object Room in the «glossary section» Booking
- **when** a run whose «step» names Guest writes its «report»
- **then** the «report» holds each «term» with its kind, definition, section and the line that declared it
- **then** the «step»'s «term ref» resolves to Guest

## ✓ `given glossary` writes the module of term handles a Vitest config generates
`packages/vitest/test/command.test.ts > npx given glossary > `given glossary` writes the module of term handles a Vitest config generates`

- **given** a Vitest config whose «plugin» generates «term handles» from a «Markdown glossary»
- **when** the «given command» runs as `given glossary`
- **then** it writes the module, with a «term handle» for each «term»

## ✓ Attaching bytes that are no image fails the run, even one that writes no report
`packages/vitest/test/images.test.ts > a run that attaches images > Attaching bytes that are no image fails the run, even one that writes no report`

- **given** a «scenario» that attaches the bytes of a text, and a «reporter» without an output
- **when** Vitest runs it
- **then** the run fails
- **then** the message names the «attachment» and says what to pass instead

## ✓ A step that names a term the Markdown glossary lacks fails
`packages/vitest/test/markdown-glossary.test.ts > a Markdown glossary > A step that names a term the Markdown glossary lacks fails`

- **given** a «Markdown glossary» with the «term» Guest
- **when** a «step» names Guestt through `term('Guestt')`
- **then** that «step»'s test fails, saying the «glossary» has no such «term»

## ✓ A Vitest project without the plugin runs beside one with it, which alone records
`packages/vitest/test/projects.test.ts > A Vitest project without the plugin runs beside one with it, which alone records`

- **given** a config with two Vitest «projects», the «plugin» in only one of them
- **when** `vitest run` runs them both
- **then** the run passes
- **then** the «project» with the «plugin» alone writes a «report»

## ✓ An error finding fails the Vitest run, which still writes its report
`packages/vitest/test/reporter.test.ts > the narration lint > An error finding fails the Vitest run, which still writes its report`

- **given** a passed «scenario» without a When «step», and `missing-phase` set to error
- **when** the «reporter» ends the run
- **then** it prints the «lint finding»
- **then** it writes the «report»
- **then** the run fails

## ✓ The reporter gives each outcome the status pytest-given names
`packages/vitest/test/reporter.test.ts > the reporter > The reporter gives each outcome the status pytest-given names`

- **given** «scenarios» that pass, fail, fail in a hook, are skipped, to do, or `test.fails`
- **when** the «reporter» has built the «report» of their run
- **then** each has the «status» pytest-given names: passed, failed, error, skipped or xfailed
- **then** a `test.fails` that passes is failed
- **then** a todo, and a skip with a note, keep their reason

## ✓ A scenario whose body passed is an error when a hook fails, even softly
`packages/vitest/test/reporter.test.ts > the reporter > A scenario whose body passed is an error when a hook fails, even softly`

- **given** «scenarios» with a `beforeEach` that fails softly, or an `afterEach` that fails
- **when** the «reporter» has built the «report» of their run
- **then** one whose body passes has the «status» error, a `test.fails` too
- **then** one whose body fails is failed, or xfailed as a `test.fails`

## ✓ A test without `scenario()` stays out of the report
`packages/vitest/test/reporter.test.ts > the reporter > A test without `scenario()` stays out of the report`

- **given** a test with «step lines», but without `scenario()` among its options
- **when** the «reporter» has built the «report» of its run
- **then** the «report» holds no «scenario» of it, beside the ones of the tests with `scenario()`

## ✓ The report orders its scenarios by test file, whichever finished first
`packages/vitest/test/reporter.test.ts > the reporter at the edges of a run > The report orders its scenarios by test file, whichever finished first`

- **given** two test files, `outcomes.test.ts` and `statuses.test.ts`
- **when** Vitest hands them to the «reporter» with `statuses.test.ts` first
- **then** the «report» holds the «scenarios» of `outcomes.test.ts` first

## ✓ A step whose text is no string fails the run
`packages/vitest/test/reporter.test.ts > a mistake Given.js refuses in a worker fails the run and writes no report > A step whose text is no string fails the run`

- **given** a «scenario» in untyped code that calls `Given` with a number
- **when** the «reporter» ends its run
- **then** the refusal says what a «step»'s text is, and names the test

## ✓ A concurrent scenario fails the run, though nothing runs beside it
`packages/vitest/test/reporter.test.ts > a mistake Given.js refuses in a worker fails the run and writes no report > A concurrent scenario fails the run, though nothing runs beside it`

- **given** a «scenario» in `test.concurrent`, and one alone in a `describe.concurrent`
- **when** the «reporter» ends their run
- **then** the refusal names both, and says how to run them one at a time
- **then** one with `concurrent: false` is not refused

## ✓ The runner tells a failing afterEach after a passing body from a failing body
`packages/vitest/test/runner.test.ts > the runner > The runner tells a failing afterEach after a passing body from a failing body`

- **given** a «scenario» whose body passes, and whose afterEach hook throws
- **when** the test runs
- **then** the test fails with the hook's error
- **then** its record shows a body that started and threw nothing, so the failure is the teardown's

## ✓ An error in the body keeps every step it reached
`packages/vitest/test/runner.test.ts > the runner > An error in the body keeps every step it reached`

- **given** a «scenario» whose body throws in its last «step»
- **when** the test runs
- **then** that «step» is recorded too
- **then** the error counts as the body's

## ✓ A beforeAll at the top of a file leads its scenarios
`packages/vitest/test/runner.test.ts > hooks and blocks > shared steps > A beforeAll at the top of a file leads its scenarios`

- **given** a beforeAll at a test file's top level that records "a coffee machine"
- **when** a «scenario» in that file runs
- **then** its «steps» start with that «shared step», before its own

## ✓ A step in an aroundEach hook fails the test it wraps
`packages/vitest/test/runner.test.ts > hooks and blocks > blocks that never run > A step in an aroundEach hook fails the test it wraps`

- **given** a «scenario» in a block whose aroundEach hook has a given «step»
- **when** the test runs
- **then** it fails, saying where a «step» belongs

## ✓ A `scenario()` outside a test's options fails its file
`packages/vitest/test/runner.test.ts > A `scenario()` outside a test's options fails its file`

- **given** a `scenario()` bound to a variable that two tests take as their options
- **when** the file runs
- **then** its file fails, naming the line of the call and saying to call it in each test's options
- **then** neither test runs

## ✓ A `test.for` whose `scenario()` names no rows fails its file
`packages/vitest/test/runner.test.ts > A `test.for` whose `scenario()` names no rows fails its file`

- **given** a `test.for` whose `scenario()` names no «rows»
- **when** the file runs
- **then** its file fails, naming the line of the call and saying to name the «rows» in `scenario({ rows })`

## ✓ Merged Vitest shards write the report an unsharded run writes
`packages/vitest/test/shards.test.ts > sharded runs > Merged Vitest shards write the report an unsharded run writes`

- **given** a suite of two «scenarios» run as two «shards», each writing a blob
- **when** `vitest --merge-reports` merges the blobs
- **then** it writes the «report» an unsharded run of the suite writes
- **then** the images beside it are the same too
- **then** the «narration lint» runs on the merged «report»
