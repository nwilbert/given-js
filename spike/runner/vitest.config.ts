import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// What the plugin would do with a test.runner the project set: hand it to Given.js's runner as its base.
if (process.env.SPIKE_BASE) process.env.GIVEN_BASE_RUNNER = resolve(import.meta.dirname, 'base-runner.ts');

export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ['cases/**/*.test.ts'],
    runner: './runner.ts',
    reporters: ['default', './reporter.ts'],
  },
});
