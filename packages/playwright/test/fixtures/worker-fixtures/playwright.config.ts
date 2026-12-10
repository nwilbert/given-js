import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  reporter: [['line'], ['../../../src/reporter.ts']],
  projects: [{ name: 'desktop' }, { name: 'phone' }],
});
