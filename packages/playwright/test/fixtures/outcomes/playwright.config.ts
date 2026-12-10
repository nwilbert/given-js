import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  retries: 0,
  timeout: 3000,
  reporter: [['../tree-reporter.ts'], ['../../../src/reporter.ts', { title: 'Outcomes' }]],
});
