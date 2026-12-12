// Read by worker-fixtures.test.ts, never run: the fixtures, hooks and tests its fake results point at.
export const test = base.extend<{ cup: string; mug: string }, { water: number; tank: number; beans: number }>({
  water: [async ({}, use) => use(1), { scope: 'worker' }],
  tank: [async ({ water }, use) => use(1), { scope: 'worker', title: 'Fill the tank' }],
  beans: [async ({}, use) => use(1), { scope: 'worker' }],
  cup: async ({ beans }, use) => use('cup'),
  mug: [async ({ tank }, use) => use('mug'), { auto: true }],
  grinder: [importedGrinder, { scope: 'worker' }],
  boiler: [async ({}, use) => use(1), { scope: 'worker', timeout: 60 * 1000 }],
  scoped: [async ({}, use) => use(1), { scope: SCOPE }],
  broken: async ({}, use) => use(1),
  ...more,
});
const refilled = test.extend({ tank: async ({ tank, beans }, use) => use(tank) });
const built = base.extend(fixtures);
const decaf = base.extend({ beans: [async ({}, use) => use(0), { scope: 'worker' }] });

test.describe('hooked', () => {
  test.beforeEach(({ cup }) => {});
  test.afterEach(({ tank }) => {});
  test.beforeEach(() => {});
  test.beforeAll(({ beans }) => {});
  test.beforeEach(imported);
  test.beforeAll(imported);
});

test('beans', ({ beans }) => {});
test('both', ({ beans, tank }) => {});
test('tank', ({ tank }) => {});
test('none', () => {});
test('boiler', ({ boiler }) => {});
test('grind', ({ beans }) => {});
test('imported', imported);
