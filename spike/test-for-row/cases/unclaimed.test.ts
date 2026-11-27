import { test } from 'vitest';
import { cases } from '../adapter.ts';

test.for(cases([{ n: 1 }]))('no scenario $n', () => {});
