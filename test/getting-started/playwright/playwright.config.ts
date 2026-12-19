// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [['list'], ['@given-js/playwright/reporter', { output: 'reports/given' }]],
  // Not in the docs: the page the scenario opens, which a real suite has of its own.
  use: { baseURL: 'http://localhost:5317' },
  webServer: { command: 'node kiosk.ts', url: 'http://localhost:5317/kiosk' },
});
