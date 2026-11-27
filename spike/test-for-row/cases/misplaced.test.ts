import { test } from 'vitest';
import { cases, scenario } from '../adapter.ts';

const rows = cases([{ n: 1 }, { n: 2 }]);

test('a plain scenario', scenario(), () => {});

test.for(rows)('rows marked away from here $n', scenario(), () => {});
