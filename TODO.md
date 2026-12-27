# TODO

## Now

## Next

## Later

- [ ] Propose to Vitest an API that hands a runner or reporter each `test.for` and `test.each`
      case's row, such as the row on the task. It would make `cases(…)` unnecessary.
- [ ] Record steps in Playwright's `beforeAll` hooks, which record nothing and warn today, since no
      public API names a hook's block. Source reading could find the `test.describe` around a step
      written in the hook itself, but not in a helper the hook calls.
- [ ] Share a conformance corpus with pytest-given: report JSON files its readers accept or refuse,
      published there, for every recorder to test against.
