import { beforeAll, describe, expect, test } from 'vitest';
import { attach, Given, scenario, Then, When } from '../../../src/index.ts';
import { png } from '../../../../../test/png.ts';

describe('in a block', () => {
  beforeAll(() => {
    Given`a kiosk`;
    attach('Kiosk', png('kiosk'));
  });

  const payments = [{ euros: 1 }, { euros: 2 }];
  test.for(payments)('Paying $euros', scenario({ rows: payments }), ({ euros }) => {
    When`I pay ${euros} €`;
    attach('Display', png(`${String(euros)} €`));
  });
});

test('Retrying', { retry: 1, ...scenario() }, ({ task }) => {
  const attempt = task.result?.retryCount ?? 0;
  Then`the attempt that passed is shown`;
  attach('Attempt', png(`attempt ${String(attempt)}`));
  expect(attempt).toBe(1);
});
