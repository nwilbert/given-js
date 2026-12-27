import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

const rows = [{ euros: 1 }, { euros: 2 }];
test.for(rows)('Paying $euros for a coffee', scenario({ rows }), ({ euros }) => {
  When`I pay ${euros} €`;
});
