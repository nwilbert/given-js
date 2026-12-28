---
title: Coming from pytest-given
---

# Coming from pytest-given

Given.js narrates the way pytest-given does and writes the same report. The table shows
what to write instead of each pytest-given form, with Vitest's `test`. For what differs under Playwright
Test, see [Playwright](../playwright.md).

| pytest-given                                               | Given.js                                                                                           | See                                                                                 |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `#!py @scenario('Title', tags=[…])`                        | `#!ts test('Title', scenario({ tags: […] }), () => …)`                                             | [`scenario()`](../narration/scenarios.mdx#scenario)                                 |
| `#!py @pytest.mark.parametrize` + `#!py pytest.param(id=)` | `#!ts const rows = [named('id', { … }), { … }]`, `#!ts test.for(rows)('…', scenario({ rows }), …)` | [Rows](../narration/parameter-tables.mdx#rows)                                      |
| `#!py @scenario(..., group_parametrized=False)`            | `#!ts scenario({ groupCases: false })`                                                             | [Declining the merge](../narration/parameter-tables.mdx#declining-the-merge)        |
| `#!py @scenario(t'… {case.col} …')`                        | `#!ts '… $col …'`, Vitest's own title placeholder                                                  | [Scenario titles](../narration/parameter-tables.mdx#scenario-titles)                |
| `#!py with given(t'… {x} …'):`                             | ``#!ts Given`… ${x} …`;`` and then the step's statements                                           | [`Given` / `When` / `Then`](../narration/scenarios.mdx#given--when--then)           |
| `#!py when_then(w, t)` + `#!py pytest.raises`              | ``#!ts When`…`;``, ``#!ts Then`…`;`` and then `#!ts expect(() => …).toThrow()`                     | [Expected errors](../narration/scenarios.mdx#expected-errors)                       |
| a fixture + `#!py @given('label')`                         | a `Given` step in `beforeEach`, `beforeAll` or a test fixture                                      | [In hooks and fixtures](../narration/scenarios.mdx#in-hooks-and-fixtures)           |
| `#!py @when(lambda amount: t'I insert {amount}')`          | a step line in the function: ``#!ts When`I insert ${amount}`;``                                    | [On helper functions](../narration/scenarios.mdx#on-helper-functions)               |
| `{x!r}`                                                    | `#!ts ${literal(x)}`                                                                               | [Substitutions](../narration/step-text.md#substitutions)                            |
| `{flag:true phrase\|false phrase}`                         | `#!ts ${flag ? 'true phrase' : 'false phrase'}`                                                    | [Boolean phrases](../narration/step-text.md#boolean-phrases)                        |
| `#!py g['Guest']`, `.l`, `.s`, `#!py g['x']('other')`      | `#!ts terms.Guest`, `#!ts terms.guest`, `.s`, `#!ts terms.x('other')`                              | [Term refs](../narration/glossary.md#term-refs)                                     |
| `#!py attach(label, content)`                              | `#!ts attach(label, content)`                                                                      | [Attachments](../narration/attachments.md)                                          |
| `#!py @pytest.mark.xfail(strict=True)`                     | `#!ts test.fails`                                                                                  | [Expected failures](../narration/scenarios.mdx#skipped-tests-and-expected-failures) |
| nested steps                                               | none: the report lists a scenario's steps in one level                                             | [Nested steps](../narration/scenarios.mdx#nested-steps)                             |
| `pytest-given skills install`                              | `npx given skills install`                                                                         | [The `given` command](./given-command.md)                                           |
| `--given-report PATH`                                      | the `output` and `formats` options, or `GIVEN_OUTPUT` and `GIVEN_FORMATS` for one run              | [Producing reports](../reports/producing-reports.md)                                |
| `--given-lint`, `given_lint_rules`, `given_lint_ignore`    | `GIVEN_LINT`, the `lint` option's `rules` and `ignore`                                             | [Narration lint](./narration-lint.md)                                               |

For an image, `attach` takes bytes but no path: pass `readFileSync(path)`.

Not in Given.js yet: domain stories and pins, and the narration lint's rules that read a step's code.
