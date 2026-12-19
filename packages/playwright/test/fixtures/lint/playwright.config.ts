import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  reporter: [
    ['list'],
    [
      '../../../src/reporter.ts',
      {
        glossary: { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
        lint: { enabled: true },
      },
    ],
  ],
});
