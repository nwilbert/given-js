import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  reporter: [['line'], ['../../../src/reporter.ts', { glossary: { module: './language.ts' } }]],
});
