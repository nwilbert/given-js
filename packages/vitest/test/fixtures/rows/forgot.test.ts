import { test } from 'vitest';
import { scenario } from '../../../src/index.ts';

test.for([{ euros: 1 }, { euros: 2 }])('Paying', scenario(), () => {});
