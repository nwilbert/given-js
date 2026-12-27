# The narration lint

The narration lint checks the report a run builds, and its glossary, against the rules below. Turn
it on with the `lint` option, `lint: { enabled: true }`, in the Vitest plugin's options or the
Playwright reporter's, or for one run with `GIVEN_LINT=true`; `GIVEN_LINT=false` turns it off. A
_warn_ lint finding prints in the summary at the end of the run. Only an _error_ lint finding fails
the run, once the report is written. A run with no lint findings says so.

| Rule                        | Default | Catches                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `missing-phase`             | warn    | A passed scenario that doesn't cover all three phases. Steps in `beforeEach` hooks and fixtures count, and under Vitest steps in `beforeAll` hooks too.                                                                                                                                                                                                                                             |
| `tag-shadows-term`          | warn    | A scenario tag whose derived ID duplicates a glossary term's.                                                                                                                                                                                                                                                                                                                                       |
| `avoided-word`              | warn    | A glossary term's avoided word, or its S-form, as a whole word in any case, with a hyphen or a space between its words, in the plain text of a scenario title or a step. Term refs, values and code spans are not checked, but both phrases of a Boolean phrase pair are. Use a term ref to the preferred term, or reword. If the word is right after all, remove it from the term's avoided words. |
| `unresolved-definition-ref` | warn    | A bold span in a glossary definition that names no term. Fix the name if the term was renamed. Put an example word in a code span or quotes, and use italics for emphasis. Ignore one with `unresolved-definition-ref: <term-id glob>`.                                                                                                                                                             |
| `dead-term`                 | off     | A glossary term that no scenario title and no step references. Off by default, because an unreferenced term is normal. Turn it on where every glossary term is meant to be used.                                                                                                                                                                                                                    |

`rules` overrides a rule's severity (`{ 'dead-term': 'warn' }`). Each `ignore` entry is a pattern
over a finding's subject, with `*` and `?`, optionally limited to one rule with a `rule:` prefix:
`'missing-phase: test/kiosk.test.ts > refunds > *'`. A scenario's subject is its ID as the report
shows it, a case of its own its node ID. Playwright joins an ID's parts with `›`, not `>`.

The rules that read a step's code, such as a `Then` that checks nothing or a step with no code, are
not here yet: they come with an ESLint plugin. Until then, the review catches them.

**Treat a `missing-phase` warning as a prompt to restructure, not to suppress.** It nearly always
marks a hidden `When`: the call under test sits in a `Given` or folded into a `Then`'s `expect`. An
`ignore` entry is only for an honestly two-phase scenario, and it costs more than it seems. An entry
that suppresses nothing is a `stale-ignore` error, which can't be downgraded or ignored, so a run of
one file with the lint on fails whenever it skips the suppressed test.
