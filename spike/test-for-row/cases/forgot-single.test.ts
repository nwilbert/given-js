import { test } from 'vitest';
import { scenario } from '../adapter.ts';

test.for([{ n: 1 }])('forgot cases on one row $n', scenario(), () => {});
