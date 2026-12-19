import { expect, test } from 'vitest';
import { Given, scenario, Then } from '../../../src/index.ts';

test('serves without being asked', scenario(), () => {
  Given`a coffee machine`;
  Then`it serves a coffee`;
  expect(1).toBe(1);
});
