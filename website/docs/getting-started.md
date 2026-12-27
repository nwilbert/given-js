# Getting started

This page sets Given.js up for Vitest. For browser tests under Playwright Test, see
[Playwright](./playwright.md).

Given.js needs **Node.js 24** or later and **Vitest 5.1** or later. Rendering its reports as HTML or
Markdown also needs **[uv](https://docs.astral.sh/uv/getting-started/installation/) 0.10** or later, which you
install yourself; it fetches everything else the rendering needs, Python included.

```bash
npm install --save-dev @given-js/vitest
```

If AI agents work in your repository, also install the bundled
[agent skills](./ai-agents.md#agent-skills):

```bash
npx given skills install
```

Add the plugin to the Vitest config, with the directory the report goes in:

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [given({ output: 'reports/given', title: 'Coffee Shop' })],
});
```

Then narrate a test. A test becomes a scenario with `scenario()` among its arguments, and its steps
are lines of their own:

```ts
import { beforeEach, expect, test } from 'vitest';
import { attach, Given, scenario, Then, When } from '@given-js/vitest';

let machine: { coffees: number };

beforeEach(() => {
  Given`a coffee machine with 10 coffees`;
  machine = { coffees: 10 };
});

test('Buying a coffee takes one from the machine', scenario({ tags: ['checkout'] }), () => {
  When`I buy a coffee`;
  machine.coffees -= 1;
  Then`the machine has ${machine.coffees} coffees left`;
  expect(machine.coffees).toBe(9);
  attach('Machine state', machine);
});
```

Run Vitest as usual. The run writes `reports/given/report.json`; `GIVEN_OUTPUT=<dir>` sets the
directory for one run instead, over the option, and without either, nothing is written.

With uv installed, render the report:

```bash
npx given report reports/given/report.json -o reports/given/report.html
npx given report reports/given/report.json -o reports/given/report.md
```

The extension after `-o` picks the format. The HTML report is one file you can open directly in a
browser, with a folder beside it once a test [attaches images](./narration/attachments.md#images). With `formats: ['html']` in the
plugin's options, or `GIVEN_FORMATS=html,md`, the plugin renders it next to `report.json` itself,
through uv too.
[Producing reports](./reports/producing-reports.md) covers the other rendering options, and what a
report holds about failures.

The coffeeshop example's report shows this same scenario:
[Buying a coffee takes one from the machine](pathname:///given-js/examples/coffeeshop.html#scenario=coffeeshop/buying-a-coffee-takes-one-from-the-machine).

If your ESLint config uses `no-unused-expressions`, turn on its `allowTaggedTemplates` option: a
step is a tagged template standing as a statement of its own. A title that names glossary terms needs
[one more option](./narration/step-text.md#scenario-titles).

Next: [Scenarios & steps](./narration/scenarios.md) for the full API, or the [Examples](/examples)
page for finished reports, with the test code behind each.
