import { test } from 'vitest';
import { scenario } from '../adapter.ts';

test.for([{ n: 1 }, { n: 2 }])('forgot cases $n', scenario(), () => {});
