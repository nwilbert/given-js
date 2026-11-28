import { test } from 'vitest';
import { cases, scenario, Then } from '../../../src/index.ts';

test.for(cases([{ euros: 1 }, { euros: 2 }]))('Refused $euros', scenario(), ({ euros }) => {
  const order = { total: euros * 2 };
  Then`it costs ${order.total}`;
});
