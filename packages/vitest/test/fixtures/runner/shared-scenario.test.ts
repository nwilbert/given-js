import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

// One scenario(…) for two tests: the report would show both at this line.
const narrated = { ...scenario(), timeout: 5_000 };

test('Buying a coffee', narrated, () => {
  When`I buy a coffee`;
});

test('Paying', narrated, () => {
  When`I pay`;
});
