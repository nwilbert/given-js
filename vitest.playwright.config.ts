import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';
import { coverageGate, SELF_REPORT } from './vitest.projects.ts';

// The Playwright adapter's coverage gate (pnpm coverage:playwright). Its tests run the sources over
// fakes of Playwright's objects, since the runs its e2e tests start are processes of their own.
export default defineConfig(coverageGate('playwright', [given(SELF_REPORT)]));
