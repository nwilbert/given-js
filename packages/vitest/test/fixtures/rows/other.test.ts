import { test } from 'vitest';
import { scenario } from '../../../src/index.ts';

const payments = [{ euros: 1 }, { euros: 2 }];
const refunds = [{ euros: 3 }, { euros: 4 }];
test.for(payments)('Paying $euros', scenario({ rows: refunds }), () => {});
