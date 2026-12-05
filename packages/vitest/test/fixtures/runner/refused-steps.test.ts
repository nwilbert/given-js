import { test } from 'vitest';
import { attach, Given, scenario } from '../../../src/index.ts';

test.fails('a refused step it expected to fail', scenario(), () => {
  const flavor = 'mocha';
  Given`a **${flavor}** coffee`;
});

test.fails('an attachment without a step it expected to fail', scenario(), () => {
  attach('receipt', 'paid');
});
