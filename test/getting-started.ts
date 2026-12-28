// The projects the docs' Getting started page sets up, one per tab, under test/getting-started/.
// test:packed runs them against the tarballs and holds them to the page; the release workflow runs
// them against the registry after publishing (scripts/test-published.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Report } from '../packages/core/src/schema.ts';
import { validateReport } from './validate.ts';

export type Adapter = 'vitest' | 'playwright';

export const gettingStarted = fileURLToPath(new URL('getting-started/', import.meta.url));

/** Each project's one scenario, and the files the docs page shows word for word. */
export const projects: Record<Adapter, { scenario: string; page: string; files: string[] }> = {
  vitest: {
    scenario: 'Buying a coffee takes one from the machine',
    page: 'getting-started.mdx',
    files: ['vitest.config.ts', 'coffee.test.ts'],
  },
  // Its config adds the server of the page the scenario opens to the one the docs show.
  playwright: {
    scenario: 'Cancelling returns the money',
    page: 'getting-started.mdx',
    files: ['kiosk.spec.ts'],
  },
};

/** What is wrong with a project's report, which holds its one scenario, passed. */
export function reportProblems(adapter: Adapter, report: Report): string[] {
  const scenarios = report.scenarios.map((s) => `${s.narration.text}: ${s.status}`);
  const expected = `${projects[adapter].scenario}: passed`;
  return [
    ...validateReport(report),
    ...(scenarios.length === 1 && scenarios[0] === expected
      ? []
      : [`expected the one scenario '${expected}', got: ${scenarios.join('; ') || 'none'}`]),
  ];
}

/** The TypeScript code blocks of a page under website/docs/. */
export function codeBlocks(page: string): string[] {
  const markdown = readFileSync(join(gettingStarted, '..', '..', 'website', 'docs', page), 'utf8');
  return [...markdown.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map((match) => match[1] ?? '');
}
