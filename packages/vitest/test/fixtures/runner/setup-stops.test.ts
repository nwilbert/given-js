import { beforeEach, test } from 'vitest';
import { Given, scenario, When } from '../../../src/index.ts';

beforeEach(({ task }) => {
  Given`an open shop`;
  if (task.name === 'Paying 1') throw new Error('the shop burned down');
});

const payments = [{ euros: 1 }, { euros: 2 }];
test.for(payments)('Paying $euros', scenario({ rows: payments }), ({ euros }) => {
  When`I pay ${euros} €`;
  throw new Error('sold out');
});
