import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  retries: 0,
  reporter: [['../tree-reporter.ts'], ['../../../src/reporter.ts', { title: 'Outcomes' }]],
});
