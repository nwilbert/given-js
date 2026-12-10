import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  reporter: [['line'], ['../../../src/reporter.ts']],
  projects: [
    { name: 'setup', testMatch: 'power.setup.ts' },
    { name: 'desktop', testMatch: '*.spec.ts', dependencies: ['setup'] },
    { name: 'phone', testMatch: '*.spec.ts', dependencies: ['setup'] },
  ],
});
