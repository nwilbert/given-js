import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  retries: 1,
  reporter: [['line'], ['../../../src/reporter.ts']],
});
