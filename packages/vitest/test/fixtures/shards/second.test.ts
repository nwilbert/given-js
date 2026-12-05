import { expect, test } from 'vitest';
import { scenario, Then, When } from '../../../src/index.ts';

test('Sipping a hot coffee', scenario(), () => {
  When`I sip the coffee`;
  Then`it is cool enough`;
  expect('too hot').toBe('cool');
});

test('without scenario', () => undefined);
