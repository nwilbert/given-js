import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  reporter: [['list'], ['../tree-reporter.ts'], ['../../../src/reporter.ts', { locale: 'de-DE' }]],
});
