# TODO

## Now

## Next

## Later

- [ ] Propose to Vitest an API that hands a runner or reporter each `test.for` and `test.each`
      case's row, such as the row on the task. It would make `cases(…)` unnecessary.
- [ ] Record steps in Playwright's `beforeAll` hooks, which record nothing and warn today, once a
      suite needs it: `beforeEach` and worker fixtures cover most setup. The step tree nests such a
      step under its hook, whose location is the `test.beforeAll` call, so source reading can find
      the `test.describe` around it, unless a helper registers the hook.
