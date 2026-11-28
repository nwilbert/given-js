import { defineConfig, type ReporterDescription } from '@playwright/test';

const reporters: ReporterDescription[] = [['line'], ['./reporter.ts']];
if (process.env.SPIKE_BLOB) reporters.push(['blob', { outputDir: process.env.SPIKE_BLOB }]);

export default defineConfig({
  testDir: './cases',
  testMatch: '*.pw.spec.ts',
  retries: 1,
  fullyParallel: true,
  reporter: reporters,
  projects: [{ name: 'alpha' }, { name: 'beta' }],
});
