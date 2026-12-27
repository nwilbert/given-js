import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

const rows = [{ euros: 3 }, { euros: 4 }];
test.for(rows)('Paying $euros for a tea', scenario({ rows }), ({ euros }) => {
  When`I pay ${euros} €`;
});
