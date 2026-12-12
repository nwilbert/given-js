// Parsed by fixtures.test.ts, never run.
const test = base.extend<{ cup: string }, { tank: number }>({
  tank: [
    async ({ beans, water: w }, use) => {
      await use(w);
    },
    { scope: 'worker', title: 'Fill the tank', timeout: 5000 },
  ],
  cup: async ({ tank }: { tank: number }, use) => use('cup'),
  mug: [makeMug, { auto: true }],
  async lid({ cup }, use) {
    await use(cup);
  },
  saucer: saucer,
  spoon,
  locale: ['de', { option: true }],
  'kettle': async ({}, use) => use(1),
  none: async () => {},
  imported: importedFixture,
  built: build(),
  rest: async ({ cup, ...all }, use) => use(all),
  plain: async (all, use) => use(all),
  dynamic: [async ({}, use) => use(1), options],
  named: [async ({}, use) => use(1), { title: label }],
  ['quoted']: async ({ 'kettle': k }, use) => use(k),
  holey: [, { auto: true }],
  spreadArgs: async (...args) => {},
  cast: [(async ({ cup }, use) => use(cup)) satisfies Fixture, { scope: 'worker' as const }],
  spreadOptions: [async ({}, use) => use(1), { ...defaults }],
  timed: [async ({}, use) => use(1), { scope: 'worker', timeout: 60 * 1000 }],
  constant: [async ({}, use) => use(1), { scope: 'worker' } as const],
  [computed]: async ({}, use) => use(1),
  ...spread,
});
function makeMug({ cup }, use) {}
const saucer = async ({ cup, tank }, use) => {};
export function spoon({}, use) {}

test.use({ cup: (async ({ cup, lid }, use) => use(cup)) as never });
const other = base.extend(fixtures);

test.beforeEach(async ({ cup }) => {});
test.afterEach('Rinse', ({ mug }) => {});
test('Brewing', scenario(), async ({ page, tank }) => {});
test('By name', brew);
test('Imported', importedTest);
test('No function', scenario());
async function brew({ saucer }) {}
