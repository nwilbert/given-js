import { expect } from '@playwright/test';
import { Given, scenario, test, Then, When } from '@given-js/playwright';

test.beforeEach(async ({ page }) => {
  Given`a coffee kiosk that charges 2 €`;
  await page.goto('/kiosk');
});

test('Cancelling returns the money', scenario({ tags: ['checkout'] }), async ({ page }) => {
  When`I insert 1 € and cancel`;
  await page.getByRole('button', { name: 'Insert 1 €' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  Then`I get 1 € back`;
  await expect(page.getByRole('status')).toHaveText('Returned 1 €');
});
