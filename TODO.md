# TODO

## Now

## Next

## Later

- [ ] Propose to Vitest an API that hands a runner or reporter each `test.for` and `test.each`
      case's row, such as the row on the task. It would make `scenario({ rows })` unnecessary.
- [ ] Record steps in Playwright's `beforeAll` hooks, which record nothing and warn today, once a
      suite needs it: `beforeEach` and worker fixtures cover most setup. The step tree nests such a
      step under its hook, whose location is the `test.beforeAll` call, so source reading can find
      the `test.describe` around it, unless a helper registers the hook.
- [ ] Share glossary cases with pytest-given, once its glossary rules next change: names with their
      IDs and forms, and Markdown files with the terms they give, or the line they are refused at.
      pytest-given defines them, as the authority on the rules, and its own tests run them. Given.js
      runs its port over a copy at the pinned version, with a drift check like the schema's.
