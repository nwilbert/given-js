// A coffee kiosk's page, tested by Playwright on a desktop and a phone. Removing Given.js from this
// file deletes the import of the steps, the step lines, the attach lines and the scenario(…)
// arguments, unwraps named(…), and imports test from @playwright/test again.
import { expect, type Page } from '@playwright/test';
import { attach, Given, named, scenario, test, Then, When } from '@given-js/playwright';

test.beforeEach(async ({ page }) => {
  Given`a coffee kiosk that charges 2 €`;
  await page.goto(new URL('kiosk.html', import.meta.url).href);
});

// Playwright's own test.step nests the clicks under one entry of its report and trace.
async function insert(page: Page, euros: number): Promise<void> {
  await test.step(`insert ${euros} €`, async () => {
    When`I insert ${euros} €`;
    for (let coin = 0; coin < euros; coin++) {
      await page.getByRole('button', { name: 'Insert 1 €' }).click();
    }
  });
}

// Each row is a test of its own, and the report shows them as one scenario with a parameter table.
for (const row of [
  named('a-euro-short', { euros: 1, served: false }),
  { euros: 2, served: true },
  { euros: 3, served: true },
]) {
  const { euros, served } = row;
  test(
    `Paying ${euros} €, and the coffee is ${served ? 'served' : 'refused'}`,
    scenario({ row, tags: ['checkout'] }),
    async ({ page }) => {
      await insert(page, euros);
      When`I buy a coffee`;
      await page.getByRole('button', { name: 'Buy a coffee' }).click();
      Then`the kiosk ${served ? 'serves it' : 'asks for the rest'}`;
      await expect(page.getByRole('status')).toHaveText(
        served ? 'Enjoy your coffee' : 'Insert 1 € more',
      );
    },
  );
}

test(
  'Cancelling an order returns the money',
  scenario({ tags: ['checkout'] }),
  async ({ page }) => {
    await insert(page, 2);
    When`I cancel the order`;
    await page.getByRole('button', { name: 'Cancel' }).click();
    Then`I get 2 € back`;
    await expect(page.getByRole('status')).toHaveText('Returned 2 €');
    Then`the kiosk holds no credit of mine`;
    const credit = page.getByText('Credit:');
    await expect(credit).toHaveText('Credit: 0 €');
    attach('Display', await credit.innerText());
  },
);

test('The display fits the screen', scenario(), async ({ page, isMobile }) => {
  When`I look at the kiosk on a ${isMobile ? 'phone' : 'desktop'}`;
  const order = await page.getByRole('region', { name: 'Order' }).boundingBox();
  const display = await page.getByRole('region', { name: 'Display' }).boundingBox();
  Then`the display is ${isMobile ? 'below' : 'beside'} the buttons`;
  expect((display?.y ?? 0) > (order?.y ?? 0)).toBe(isMobile);
  attach('Kiosk', await page.screenshot());
});

test('Retry rendering (passes on its second attempt)', scenario(), async ({ page }, testInfo) => {
  When`I reload the kiosk`;
  await page.reload();
  Then`the report shows the attempt that passed`;
  expect(testInfo.retry).toBe(1);
  await expect(page).toHaveTitle('Coffee kiosk');
});

test('Failure rendering (intentionally failing)', scenario(), async ({ page }) => {
  When`I buy a coffee without paying`;
  await page.getByRole('button', { name: 'Buy a coffee' }).click();
  Then`the kiosk serves it`;
  expect(await page.getByRole('status').innerText()).toBe('Enjoy your coffee');
});
