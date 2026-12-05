import { test } from 'vitest';
import { cases, scenario } from '../../../src/index.ts';

const rows = cases([{ euros: 1 }, { euros: 2 }]);
test.for(rows)('Paying $euros', scenario(), () => {});
