import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { oneProjectError, projectDir } from '../src/projects.ts';
import { runNode, vitestCli } from './golden.ts';

const fixture = fileURLToPath(new URL('fixtures/projects/', import.meta.url));

/** Runs the fixture's two projects through the Vitest CLI, with `args` added. */
async function run(...args: string[]) {
  const output = mkdtempSync(join(tmpdir(), 'given-projects-'));
  const exit = await runNode(fixture, vitestCli('run', '--reporter=dot', ...args), {
    GIVEN_OUTPUT: output,
  });
  return { output, ...exit };
}

function scenarioIds(file: string): string[] {
  const report = JSON.parse(readFileSync(file, 'utf8')) as { scenarios: { id: string }[] };
  return report.scenarios.map((s) => s.id);
}

describe('a config with several projects', () => {
  test('fails to start without --project, naming them', { timeout: 60_000 }, async () => {
    const { code, stderr, output } = await run();
    expect(code).not.toBe(0);
    expect(stderr).toContain(
      'Given.js: this config has the projects unit and browserish. Given.js records one project per run: pick one with vitest --project <name>.',
    );
    expect(existsSync(join(output, 'report.json'))).toBe(false);
  });

  test(
    'with --project, writes that project alone into a directory named after it',
    { timeout: 60_000 },
    async () => {
      const { code, output } = await run('--project', 'unit');
      expect(code).toBe(0);
      expect(scenarioIds(join(output, 'unit', 'report.json'))).toEqual([
        'test/fixtures/projects/unit.test.ts > Buying a coffee',
      ]);
      expect(existsSync(join(output, 'report.json'))).toBe(false);
    },
  );
});

describe('projectDir', () => {
  test.for([
    ['unit', 'unit'],
    ['browser (chromium)', 'browser-chromium-'],
    ['a/b', 'a-b'],
    ['..', '-'],
  ] as const)('%s is %s', ([name, dir]) => {
    expect(projectDir(name)).toBe(dir);
  });
});

test('oneProjectError lists three projects', () => {
  expect(oneProjectError(['a', 'b', 'c']).message).toContain('the projects a, b and c.');
});
