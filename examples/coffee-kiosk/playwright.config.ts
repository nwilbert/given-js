import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  retries: 1,
  reporter: [['list'], ['@given-js/playwright/reporter', { title: 'Coffee Kiosk Example' }]],
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
});
