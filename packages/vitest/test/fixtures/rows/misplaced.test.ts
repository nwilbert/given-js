import { test } from 'vitest';
import { scenario } from '../../../src/index.ts';

test('Plain', scenario({ rows: [{ euros: 1 }] }), () => {});
