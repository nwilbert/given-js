// Parsed by source.test.ts, never run.
interface Order { total: number }
const order: Order = { total: 3 };
When`I pay ${euros} €`;
Then`the coffee ${served ? 'is served' : 'is refused'}`;
When`I cast ${euros as number} € and ${(order.total satisfies number)}`;
Then`the cast coffee ${served! ? 'is served' : ('is refused' as const)}`;
Then`it costs ${order.total}`;
Then`it shows ${fmt(price, { minimumFractionDigits: 2 })}`;
Given`a guest named ${literal(name)}`;
const s: string = '€😀漢'; When`after unicode ${x}`;
When`a multi-line
  template ${y}`;

describe('Coffee machine', () => {
  test('Buying a coffee', scenario({ tags: ['checkout'] }), () => {});
  test(`Template title`, scenario(), () => {});
  test(`Held ${1}`, scenario(), () => {});
  test.for(payments)('Paying for a coffee', scenario({ rows: payments }), ({ euros }) => {});
  test.each([{ euros: 2 }])('Each without rows', scenario(), ({ euros }) => {});
});

for (const { euros, served } of rows) {
  test(`Paying ${euros} euros`, scenario({ row: { euros } }), () => {});
  test(`Held: ${served
    ? 'yes'
    : 'no'}, ${fmt(euros)}`, { ...scenario({ row: { served } }) }, () => {});
  test('A literal', scenario({ row: {} }), () => {});
  test(title, scenario({ row: rows[0] }), () => {});
  const options = scenario({ row: 1 });
  test(`Cast ${euros as number} euros` as const, scenario({ row: { cast: 1 } }), () => {});
}

describe('Spread options', () => {
  test('Spread title', { ...scenario(), timeout: 5 }, () => {});
  test.for(rows as const)('Spread rows $a', { timeout: 5, ...scenario({ rows }) }, ({ a }) => {});
  test.for(payments)('Other rows', scenario({ rows: refunds, tags: [] }), ({ euros }) => {});
  test.for(payments)('Options elsewhere', scenario(options), ({ euros }) => {});
});

for (const { euros } of rows) {
  const own = { type: 'issue' };
  test(`Noted ${euros}`, { annotation: [scenario({ row: { noted: 1 } }).annotation, own] }, () => {});
  test('Not its title', () => wrapped(scenario({ row: { inner: 1 } })));
}
