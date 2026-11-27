import { defineConfig } from '@playwright/test';

export default defineConfig({ testDir: './cases-other', testMatch: '*.pw.spec.ts', reporter: 'line' });
