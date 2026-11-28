import { test } from 'vitest';
import { cases, scenario } from '../../../src/index.ts';

const rows = cases([{ euros: 1 }]);
test('Plain', scenario(), () => {});
test.for(rows)('Paying', () => {});
