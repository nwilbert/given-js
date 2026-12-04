import { afterEach, beforeEach, describe, test } from 'vitest';
import { Given, scenario, Then, When } from '../../../src/index.ts';

describe('a when step in beforeEach', () => {
  beforeEach(() => {
    When`I buy too early`;
  });
  test('is refused', scenario(), () => {
    Then`unreachable`;
  });
});

describe('a step in afterEach', () => {
  afterEach(() => {
    Given`a cleaned machine`;
  });
  test('fails the test', scenario(), () => {
    When`I buy`;
  });
});

// eslint-disable-next-line no-empty-pattern -- Vitest reads a fixture's dependencies from its first parameter
const warmTest = test.extend<{ warm: boolean }>({ warm: async ({}, use) => {
  When`the machine warms up`;
  await use(true);
} });

warmTest('a fixture narrates any phase', scenario(), ({ warm }) => {
  Then`it is warm: ${warm}`;
});
