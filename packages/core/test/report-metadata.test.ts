import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { collectMetadata, findProjectRoot } from '../src/report/metadata.ts';
import { requestedOutput, writeReport } from '../src/report/write.ts';
import type { Report } from '../src/schema.ts';

const project = fileURLToPath(new URL('fixtures/project/', import.meta.url));
const unnamed = fileURLToPath(new URL('fixtures/unnamed/', import.meta.url));
// The file system's root: no package.json, no node_modules and no Git repository.
const fsRoot = parse(tmpdir()).root;
const versions = {
  runner: { name: 'vitest', version: '5.1.2' },
  recorder: { name: '@given-js/vitest', version: '0.0.0' },
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('collectMetadata', () => {
  test('names each language in first-met order, then runtime, runner and recorder', () => {
    const { tools } = collectMetadata(project, ['b.test.js', 'a.test.ts', 'c.test.mjs'], versions);
    expect(tools.map((t) => [t.role, t.name])).toEqual([
      ['language', 'JavaScript'],
      ['language', 'TypeScript'],
      ['runtime', 'Node.js'],
      ['runner', 'vitest'],
      ['recorder', '@given-js/vitest'],
    ]);
    expect(tools[0]?.version).toMatch(/^ES20\d\d$/);
    expect(tools[2]?.version).toBe(process.versions.node);
    expect(tools[3]?.version).toBe('5.1.2');
  });

  test('names the newest ECMAScript edition whose additions the runtime has', () => {
    const regExp = RegExp as unknown as Record<string, unknown>;
    const object = Object as unknown as Record<string, unknown>;
    const g = globalThis as Record<string, unknown>;
    const saved = { escape: regExp.escape, groupBy: object.groupBy, iterator: g.Iterator };
    const edition = () => collectMetadata(project, ['a.test.js'], versions).tools[0]?.version;
    try {
      regExp.escape = () => '';
      g.Iterator = { from: () => undefined };
      expect(edition()).toBe('ES2025');
      regExp.escape = undefined;
      expect(edition()).toBe('ES2024');
      object.groupBy = undefined;
      expect(edition()).toBe('ES2023');
    } finally {
      regExp.escape = saved.escape;
      object.groupBy = saved.groupBy;
      g.Iterator = saved.iterator;
    }
  });

  test('leaves the TypeScript version and the commit null where neither can be found', () => {
    for (const name of ['GITHUB_SHA', 'CI_COMMIT_SHA', 'BUILDKITE_COMMIT']) vi.stubEnv(name, '');
    const { tools, commitSha } = collectMetadata(fsRoot, ['a.test.ts'], versions);
    expect(tools[0]).toEqual({ role: 'language', name: 'TypeScript', version: null });
    expect(commitSha).toBeNull();
  });

  test('takes the commit from CI variables first', () => {
    vi.stubEnv('GITHUB_SHA', 'abc123');
    expect(collectMetadata(project, [], versions).commitSha).toBe('abc123');
  });

  test('takes the project from package.json, else the directory name', () => {
    expect(collectMetadata(project, [], versions).project).toBe('coffee');
    expect(collectMetadata(unnamed, [], versions).project).toBe('unnamed');
  });
});

describe('findProjectRoot', () => {
  test('is the nearest directory holding a package.json', () => {
    expect(findProjectRoot(join(project, 'sub'))).toBe(resolve(project));
  });

  test('is the directory it starts from when none above holds one', () => {
    expect(findProjectRoot(fsRoot)).toBe(resolve(fsRoot));
  });
});

describe('writeReport', () => {
  test('creates the directory and writes report.json with a final newline', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'given-')), 'reports', 'given');
    const path = writeReport({ scenarios: [] } as unknown as Report, dir);
    expect(path).toBe(join(dir, 'report.json'));
    expect(readFileSync(path, 'utf8')).toBe('{\n  "scenarios": []\n}\n');
  });
});

describe('requestedOutput', () => {
  test(
    '`GIVEN_OUTPUT` moves the report of one run away from the configured output',
    scenario(),
    () => {
      Given`a ${Gj.Reporter.l} whose output option is \`reports/given\``;
      const configured = 'reports/given';
      Given`a run with \`GIVEN_OUTPUT\` naming another directory`;
      vi.stubEnv('GIVEN_OUTPUT', 'from-env');
      When`the ${Gj.Reporter.l} asks where the ${Gj.Report.l} goes`;
      const output = requestedOutput(configured);
      Then`it goes into the directory \`GIVEN_OUTPUT\` names`;
      expect(output).toBe('from-env');
    },
  );

  test('takes the option without GIVEN_OUTPUT, and with an empty one', () => {
    vi.stubEnv('GIVEN_OUTPUT', undefined);
    expect(requestedOutput('reports/given')).toBe('reports/given');
    vi.stubEnv('GIVEN_OUTPUT', '');
    expect(requestedOutput('reports/given')).toBe('reports/given');
  });

  test('takes GIVEN_OUTPUT without the option', () => {
    vi.stubEnv('GIVEN_OUTPUT', 'from-env');
    expect(requestedOutput(undefined)).toBe('from-env');
  });

  test('is null without either, and for an empty GIVEN_OUTPUT', () => {
    vi.stubEnv('GIVEN_OUTPUT', undefined);
    expect(requestedOutput(undefined)).toBeNull();
    vi.stubEnv('GIVEN_OUTPUT', '');
    expect(requestedOutput(undefined)).toBeNull();
  });
});
