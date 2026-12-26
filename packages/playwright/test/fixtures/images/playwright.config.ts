import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  retries: 1,
  reporter: [['line'], ['../../../src/reporter.ts']],
});
