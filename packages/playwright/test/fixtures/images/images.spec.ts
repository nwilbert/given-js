import { attach, Given, scenario, test as base, Then, When } from '@given-js/playwright';
import { expect } from '@playwright/test';

/** An SVG to attach, which needs no browser to draw it. */
function svg(text: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg"><text y="20">${text}</text></svg>\n`;
}

const SVG = { contentType: 'image/svg+xml' } as const;

const test = base.extend<object, { kiosk: string }>({
  // One test of a worker sets it up, and the report shows its step and image in every test.
  kiosk: [
    async ({}, use) => {
      Given`a kiosk`;
      attach('Kiosk', svg('kiosk'), SVG);
      await use('kiosk');
    },
    { scope: 'worker' },
  ],
});

for (const row of [{ euros: 1 }, { euros: 2 }, { euros: 3 }]) {
  const { euros } = row;
  test(`Paying ${euros} €`, scenario({ row }), ({ kiosk }) => {
    void kiosk;
    When`I pay ${euros} €`;
    attach('Display', Buffer.from(svg(`${euros} €`)), SVG);
  });
}

test('Leaving', scenario(), ({ kiosk }) => {
  void kiosk;
  When`I leave`;
});

test('Retrying', scenario(), ({}, { retry }) => {
  Then`the attempt that passed is shown`;
  attach('Attempt', svg(`attempt ${retry}`), SVG);
  expect(retry).toBe(1);
});
