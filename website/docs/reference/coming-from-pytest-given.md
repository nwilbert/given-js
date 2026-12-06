---
title: Coming from pytest-given
---

# Coming from pytest-given

Given.js narrates the way pytest-given does and writes the same report. The forms differ where
JavaScript and Vitest differ:

| pytest-given                                     | Given.js                                                      | See                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `@scenario('Title', tags=[…])`                   | `test('Title', scenario({ tags: […] }), () => …)`             | [`scenario()`](../narration/scenarios.md#scenario)                                 |
| `@pytest.mark.parametrize` + `pytest.param(id=)` | `test.for(cases([named('id', { … }), { … }]))`                | [Rows](../narration/parameter-tables.md#rows)                                      |
| `@scenario(..., group_parametrized=False)`       | `scenario({ groupCases: false })`                             | [Declining the merge](../narration/parameter-tables.md#declining-the-merge)        |
| `@scenario(Template('… {col} …'))`               | `'… $col …'`, Vitest's own title placeholder                  | [Scenario titles](../narration/parameter-tables.md#scenario-titles)                |
| `with given(t'… {x} …'):`                        | ``Given`… ${x} …`;`` and then the step's statements           | [`Given` / `When` / `Then`](../narration/scenarios.md#given--when--then)           |
| `when_then(w, t)` + `pytest.raises`              | ``When`…`.Then`…`;`` and then `expect(() => …).toThrow()`     | [Expected errors](../narration/scenarios.md#expected-errors)                       |
| a fixture + `@given('label')`                    | a `Given` step in `beforeEach`, `beforeAll` or a test fixture | [In hooks and fixtures](../narration/scenarios.md#in-hooks-and-fixtures)           |
| `@when(Template('I insert {amount}'))`           | `When.helper('I insert {amount}', (amount) => …)`             | [On helper functions](../narration/scenarios.md#on-helper-functions)               |
| `{x!r}`                                          | `${literal(x)}`                                               | [Holes](../narration/step-text.md#holes)                                           |
| `{flag:true phrase\|false phrase}`               | `${flag ? 'true phrase' : 'false phrase'}`                    | [Boolean phrases](../narration/step-text.md#boolean-phrases)                       |
| `g['Guest']`, `.l`, `.s`, `g['x']('other')`      | `Pg.Guest`, `.l`, `.s`, `Pg.x('other')`                       | [Term refs](../narration/glossary.md#term-refs)                                    |
| `attach(label, content)`                         | `attach(label, content)`                                      | [Attachments](../narration/attachments.md)                                         |
| `@pytest.mark.xfail(strict=True)`                | `test.fails`                                                  | [Expected failures](../narration/scenarios.md#skipped-tests-and-expected-failures) |
| `pytest-given skills install`                    | `npx given skills install`                                    | [The `given` command](./given-command.md)                                          |

Not in Given.js yet: domain stories and pins, the narration lint, and image attachments.
