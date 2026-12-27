import { beforeAll, expect, test } from 'vitest';
import { attach, Given, scenario, Then, When } from '../../../src/index.ts';

function svg(text: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg"><text y="20">${text}</text></svg>\n`;
}

beforeAll(() => {
  Given`a coffee machine`;
  attach('Machine', svg('machine'), { contentType: 'image/svg+xml' });
});

const payments = [
    { euros: 1, served: false },
    { euros: 2, served: true },
  ];
test.for(
  payments,
)('Paying for a coffee', scenario({ rows: payments }), ({ euros, served }) => {
  When`I pay ${euros} €`;
  Then`the coffee ${served ? 'is served' : 'is refused'}`;
  attach('Display', svg(`${String(euros)} €`), { contentType: 'image/svg+xml' });
  expect(euros >= 2).toBe(served);
});
