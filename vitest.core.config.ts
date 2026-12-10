import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';
import { coverageGate, SELF_REPORT } from './vitest.projects.ts';

// Core's coverage gate (pnpm coverage:core). Core imports no test runner, so its own tests reach
// all of it; the adapter's tests would add only what their nested Vitest runs blur.
export default defineConfig(coverageGate('core', [given(SELF_REPORT)]));
