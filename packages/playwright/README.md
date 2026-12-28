# @given-js/playwright

Narrated scenarios for [Playwright Test](https://playwright.dev/) suites, reported with
[pytest-given](https://github.com/nwilbert/pytest-given).

Given.js records given/when/then steps written as lines of their own in ordinary test bodies, and
writes pytest-given's report JSON, which `npx given report` renders as HTML or Markdown.

```ts
import { expect } from '@playwright/test';
import { scenario, test, Then, When } from '@given-js/playwright';

test('Cancelling returns the money', scenario(), async ({ page }) => {
  When`I insert 1 € and cancel`;
  await page.getByRole('button', { name: 'Insert 1 €' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  Then`I get 1 € back`;
  await expect(page.getByRole('status')).toHaveText('Returned 1 €');
});
```

It needs Node.js 24 or later and Playwright Test 1.65 or later.

```bash
npm install --save-dev @given-js/playwright
```

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [['list'], ['@given-js/playwright/reporter', { output: 'reports/given' }]],
});
```

**Documentation:** [Getting started](https://nwilbert.github.io/given-js/docs/getting-started/?runner=playwright)
and the rest of
[nwilbert.github.io/given-js](https://nwilbert.github.io/given-js/). For Vitest, see
[`@given-js/vitest`](https://www.npmjs.com/package/@given-js/vitest).
