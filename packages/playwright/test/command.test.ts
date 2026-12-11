import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import { givenCommand } from '@given-js/core';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { checkSkills } from '../../core/src/command/skills.ts';
import * as command from '../src/command.ts';
import type { GivenOptions } from '../src/reporter.ts';

const glossaryFixture = fileURLToPath(
  new URL('../../core/test/fixtures/glossary/table/GLOSSARY.md', import.meta.url),
);
const skills = fileURLToPath(new URL('../skills/', import.meta.url));

interface Exit {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs `given` in `cwd` as this adapter's bin does. */
async function given(cwd: string, args: string[]): Promise<Exit> {
  const exit = { code: -1, stdout: '', stderr: '' };
  const capture = (stream: 'stdout' | 'stderr') =>
    vi.spyOn(process[stream], 'write').mockImplementation((chunk: string | Uint8Array) => {
      exit[stream] += String(chunk);
      return true;
    });
  const spies = [capture('stdout'), capture('stderr')];
  const previous = process.cwd();
  process.chdir(cwd);
  try {
    exit.code = await givenCommand(args, { adapter: '@given-js/playwright', command, skills });
    return exit;
  } finally {
    process.chdir(previous);
    for (const spy of spies) spy.mockRestore();
  }
}

/** A project in the temp directory whose Playwright config is `config`, written as a module. */
function project(config: string, name = 'playwright.config.mjs'): string {
  const root = mkdtempSync(join(tmpdir(), 'given-playwright-command-'));
  copyFileSync(glossaryFixture, join(root, 'GLOSSARY.md'));
  writeFileSync(join(root, name), config);
  return root;
}

function withReporter(options: GivenOptions): string {
  const reporters = [['list'], ['@given-js/playwright/reporter', options]];
  return `export default { reporter: ${JSON.stringify(reporters)} };\n`;
}

const withModule: GivenOptions = {
  glossary: { file: 'GLOSSARY.md', format: 'table', generate: 'tests/pg.generated.ts' },
};

describe('npx given glossary', () => {
  test('writes the module the Playwright reporter generates', scenario(), async () => {
    Given`a Playwright config whose ${Gj.Reporter.l} generates ${Gj['Term handle'].l.s} from a ${Gj['Markdown glossary']}`;
    const root = project(withReporter(withModule));
    When`the ${Gj['Given command'].l} that @given-js/playwright installs runs as given glossary`;
    const result = await given(root, ['glossary']);
    Then`it writes the module, with a ${Gj['Term handle'].l} for each ${Gj.Term.l}, imported from @given-js/playwright`;
    expect(result).toEqual({
      code: 0,
      stdout: 'Given.js: wrote tests/pg.generated.ts.\n',
      stderr: '',
    });
    const module = readFileSync(join(root, 'tests', 'pg.generated.ts'), 'utf8');
    expect(module).toContain("import { term } from '@given-js/playwright';");
    expect(module).toContain("  Guest: term('Guest'),\n");
  });

  test('resolves the glossary against the directory of the config --config names', async () => {
    const root = mkdtempSync(join(tmpdir(), 'given-playwright-command-'));
    const e2e = join(root, 'e2e');
    mkdirSync(e2e);
    copyFileSync(glossaryFixture, join(e2e, 'GLOSSARY.md'));
    writeFileSync(join(e2e, 'playwright.config.mjs'), withReporter(withModule));
    expect(
      await given(root, ['glossary', '--config', join('e2e', 'playwright.config.mjs')]),
    ).toEqual({
      code: 0,
      stdout: 'Given.js: wrote e2e/tests/pg.generated.ts.\n',
      stderr: '',
    });
  });

  test('fails for a config without the reporter, or with a single other one', async () => {
    for (const config of ['export default {};\n', "export default { reporter: 'list' };\n"]) {
      expect((await given(project(config), ['glossary'])).stderr).toBe(
        'Given.js: the Playwright config has no @given-js/playwright/reporter among its reporters.\n',
      );
    }
  });

  test('fails for a config Node cannot load', async () => {
    const run = await given(project('export default {'), ['glossary']);
    expect(run.code).toBe(2);
    expect(run.stderr).toMatch(
      /^Given\.js: cannot load the Playwright config playwright\.config\.mjs: /,
    );
  });

  test('finds the config Playwright would, without --config', async () => {
    const root = project('export default {};\n', 'playwright.config.js');
    writeFileSync(join(root, 'package.json'), '{ "type": "module" }');
    writeFileSync(join(root, 'playwright.config.mjs'), withReporter(withModule));
    // Playwright prefers .js over .mjs.
    expect((await given(root, ['glossary'])).stderr).toContain('has no @given-js/playwright');
  });

  test('without a config of its own, says so', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'given-playwright-command-'));
    const previous = process.cwd();
    process.chdir(empty);
    try {
      await expect(command.readGlossaryConfig(undefined)).rejects.toThrow(
        'found no playwright.config here; name one with --config.',
      );
    } finally {
      process.chdir(previous);
    }
  });
});

test('npx given skills install writes every skill the package bundles', async () => {
  const run = await given(mkdtempSync(join(tmpdir(), 'given-playwright-command-')), [
    'skills',
    'install',
  ]);
  expect(run.code).toBe(0);
  for (const skill of readdirSync(skills)) {
    expect(run.stdout).toContain(`wrote .claude/skills/${skill}/SKILL.md\n`);
  }
});

test('ships the skills of @given-js/vitest, byte for byte: pnpm skills:copy copies them', () => {
  const vitest = fileURLToPath(new URL('../../vitest/skills/', import.meta.url));
  expect(checkSkills(vitest, skills)).toEqual([]);
});
