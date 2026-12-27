import { test } from 'vitest';
import { scenario, Then } from '../../../src/index.ts';

const payments = [{ euros: 1 }, { euros: 2 }];
test.for(payments)('Refused $euros', scenario({ rows: payments }), ({ euros }) => {
  const order = { total: euros * 2 };
  Then`it costs ${order.total}`;
});
