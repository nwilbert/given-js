import { readdirSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  actionPins,
  listing,
  lockUpdates,
  newestNode,
  newestPublishedBy,
  newestUv,
  nodePin,
  npmUpdates,
  outdated,
  uvPin,
} from '../../../scripts/outdated.ts';
import { minimumReleaseAge, releaseAgeSettings } from '../../../scripts/pnpm.ts';

const WORKFLOWS = new URL('../../../.github/workflows/', import.meta.url);
const TOOL_VERSIONS = new URL('../../../.tool-versions', import.meta.url);
const SHA = '3d3c42e5aac5ba805825da76410c181273ba90b1';

function noneHeld(name: string): string {
  throw new Error(`${name} is not held back`);
}

describe('npmUpdates', () => {
  test("lists what pnpm outdated reports, with the workspace's manifest", () => {
    const stdout = JSON.stringify({ eslint: { current: '10.15.0', latest: '10.16.0' } });
    expect(npmUpdates(stdout, 'website/package.json', noneHeld)).toEqual([
      { name: 'eslint', current: '10.15.0', latest: '10.16.0', file: 'website/package.json' },
    ]);
  });

  test('compares a package held back on purpose with the newest release its range allows', () => {
    const stdout = JSON.stringify({
      '@types/node': { current: '24.19.4', latest: '26.6.12' },
      typescript: { current: '6.0.3', latest: '7.0.2' },
    });
    const newest: Record<string, string> = {
      '@types/node@<25': '24.19.5',
      'typescript@<7': '6.0.3',
    };
    expect(npmUpdates(stdout, 'package.json', (spec) => newest[spec] ?? noneHeld(spec))).toEqual([
      { name: '@types/node', current: '24.19.4', latest: '24.19.5', file: 'package.json' },
    ]);
  });

  test("throws pnpm's own error, which it prints as JSON too", () => {
    const stdout = JSON.stringify({ error: { code: 'ERR_PNPM_X', message: 'registry is down' } });
    expect(() => npmUpdates(stdout, 'package.json', noneHeld)).toThrow('registry is down');
  });
});

describe('newestPublishedBy', () => {
  const published = {
    '6.0.1': '2026-12-01T00:00:00.000Z',
    '6.0.2': '2026-12-10T00:00:00.000Z',
    '6.0.3': '2026-12-19T00:00:00.000Z',
  };
  const newest: Record<string, string> = {
    'typescript@<7': '6.0.3',
    'typescript@<7 <6.0.3': '6.0.2',
    'typescript@<7 <6.0.3 <6.0.2': '6.0.1',
  };
  const view = (spec: string): string => newest[spec] ?? noneHeld(spec);

  test('passes over the releases published after the cutoff, as pnpm would refuse them', () => {
    const cutoff = new Date('2026-12-15T00:00:00.000Z');
    expect(newestPublishedBy('typescript@<7', cutoff, view, published)).toBe('6.0.2');
  });

  test('takes the newest release the spec allows when it is old enough', () => {
    const cutoff = new Date('2026-12-20T00:00:00.000Z');
    expect(newestPublishedBy('typescript@<7', cutoff, view, published)).toBe('6.0.3');
  });

  test('throws on a release npm gives no publish time for, rather than call it old enough', () => {
    const cutoff = new Date('2026-12-20T00:00:00.000Z');
    expect(() => newestPublishedBy('typescript@<7', cutoff, () => '6.0.4', published)).toThrow(
      'npm gives no publish time for typescript@<7: 6.0.4',
    );
  });
});

describe('minimumReleaseAge', () => {
  test("reads a workspace's release age, in minutes", () => {
    expect(minimumReleaseAge('packages: []\nminimumReleaseAge: 1440\n')).toBe(1440);
  });

  test('throws when the workspace sets none, since pnpm would then let a younger release in', () => {
    expect(() => minimumReleaseAge('packages: []\n')).toThrow(
      'pnpm-workspace.yaml sets no minimumReleaseAge',
    );
  });
});

describe('releaseAgeSettings', () => {
  test('is the release age alone in a workspace that excludes nothing from it', () => {
    expect(releaseAgeSettings('packages: []\nminimumReleaseAge: 10080\n\ncatalog: {}\n')).toBe(
      'minimumReleaseAge: 10080\n',
    );
  });

  test('takes the excluded releases along, with their comments', () => {
    const excluded = [
      'minimumReleaseAgeExclude:',
      '  # Fixes GHSA-42h4-gpjh-8xhf.',
      '  - css-what@8.1.0',
      "  - '@scope/name@1.2.3'",
    ];
    const workspace = ['minimumReleaseAge: 10080', ...excluded, 'catalog:', '  vitest: 5.1.2', ''];
    expect(releaseAgeSettings(workspace.join('\n'))).toBe(
      ['minimumReleaseAge: 10080', ...excluded, ''].join('\n'),
    );
  });
});

describe('actionPins', () => {
  test('reads each action once, with the version its comment names', () => {
    const workflow = [
      `      - uses: actions/checkout@${SHA} # v7.0.1`,
      `        uses: actions/checkout@${SHA} # v7.0.1`,
      `      - uses: github/codeql-action/init@${SHA} # v4.1.0`,
    ].join('\n');
    expect(actionPins(workflow, 'ci.yml')).toEqual([
      { name: 'actions/checkout', current: 'v7.0.1', file: 'ci.yml' },
      { name: 'github/codeql-action', current: 'v4.1.0', file: 'ci.yml' },
    ]);
  });

  test.for([
    ['a tag instead of a commit', 'actions/checkout@v7'],
    ['a commit without its version', `actions/checkout@${SHA}`],
  ])('throws on %s, which it could not compare', ([, action]) => {
    expect(() => actionPins(`- uses: ${action ?? ''}`, 'ci.yml')).toThrow(
      `ci.yml: "- uses: ${action ?? ''}" is not pinned as <action>@<commit SHA> # v<version>.`,
    );
  });

  test("reads every workflow of this repository's", () => {
    for (const file of readdirSync(WORKFLOWS)) {
      const pins = actionPins(readFileSync(new URL(file, WORKFLOWS), 'utf8'), file);
      expect(pins).toContainEqual(expect.objectContaining({ name: 'actions/checkout' }));
    }
  });
});

describe('nodePin', () => {
  test('reads the Node.js .tool-versions pins, past its comments and other tools', () => {
    expect(nodePin("# CI's tools.\nuv 0.13.12\nnodejs 24.24.0\n", '.tool-versions')).toEqual({
      name: 'node',
      current: '24.24.0',
      file: '.tool-versions',
    });
  });

  test.for([
    ['a range, which floats', 'nodejs 24\n'],
    ['a bare # line, which setup-node takes for the version', '#\nnodejs 24.24.0\n'],
    ['no Node.js', 'uv 0.13.12\n'],
  ])('throws on %s', ([, toolVersions = '']) => {
    expect(() => nodePin(toolVersions, '.tool-versions')).toThrow(
      '.tool-versions pins no exact Node.js version that setup-node reads.',
    );
  });

  test("is the Node.js of every workflow's setup-node, but for the matrix's current one", () => {
    const { current } = nodePin(readFileSync(TOOL_VERSIONS, 'utf8'), '.tool-versions');
    const allowed = [
      'node-version-file: .tool-versions',
      // The publish job has no checkout to read the file from.
      `node-version: '${current}'`,
      "node-version: ${{ matrix.node == 'current' && 'current' || '' }}",
    ];
    for (const file of readdirSync(WORKFLOWS)) {
      const workflow = readFileSync(new URL(file, WORKFLOWS), 'utf8');
      for (const [, step = ''] of workflow.matchAll(/actions\/setup-node@(.*\n.*\n.*)/g)) {
        expect(allowed, file).toContain(step.split('\n').at(-1)?.trim());
      }
    }
  });
});

test("every workflow's pnpm/action-setup leaves the switch to the locked pnpm to pnpm", () => {
  for (const file of readdirSync(WORKFLOWS)) {
    const workflow = readFileSync(new URL(file, WORKFLOWS), 'utf8');
    for (const [, step = ''] of workflow.matchAll(/pnpm\/action-setup@(.*\n.*\n.*)/g)) {
      // A version its bundled pnpm satisfies: for another, the action updates that pnpm itself,
      // outside the repository, where no lockfile holds a hash to check the download against.
      expect(step.split('\n').at(-1)?.trim(), file).toBe('version: 12');
    }
  }
});

test("no workflow lets setup-node cache pnpm's store", () => {
  // It asks pnpm for the store's path, and pnpm/action-setup's bundled pnpm answers that without
  // switching to the locked one, so a setting in pnpm-workspace.yaml newer than it fails the step.
  for (const file of readdirSync(WORKFLOWS)) {
    expect(readFileSync(new URL(file, WORKFLOWS), 'utf8'), file).not.toMatch(/^ *cache: .*pnpm/m);
  }
});

describe('newestNode', () => {
  const releases = [
    { version: 'v26.15.1', date: '2026-12-01' },
    { version: 'v24.24.1', date: '2026-12-20' },
    { version: 'v24.24.0', date: '2026-12-07' },
    { version: 'v24.23.0', date: '2026-11-30' },
  ];

  test("takes the pinned major's newest release published by the cutoff", () => {
    expect(newestNode('24.23.0', new Date('2026-12-18'), releases)).toBe('24.24.0');
  });

  test('throws when the index lists none, rather than call the pin current', () => {
    expect(() => newestNode('22.1.0', new Date('2026-12-18'), releases)).toThrow(
      'nodejs.org lists no Node.js 22 published by 2026-12-18.',
    );
  });
});

describe('uvPin', () => {
  test('reads the uv .tool-versions pins, past its comments and other tools', () => {
    expect(uvPin("# CI's uv.\nnodejs 24.24.0\nuv 0.13.12\n", '.tool-versions')).toEqual({
      name: 'uv',
      current: '0.13.12',
      file: '.tool-versions',
    });
  });

  test('throws on a range, which floats', () => {
    expect(() => uvPin('uv 0.13\n', '.tool-versions')).toThrow(
      '.tool-versions pins no exact uv version.',
    );
  });
});

describe('newestUv', () => {
  const releases = [
    { tag_name: '0.14.1', published_at: '2026-12-22T10:00:00Z' },
    { tag_name: '0.14.0', published_at: '2026-12-17T10:00:00Z' },
    { tag_name: '0.13.17', published_at: '2026-12-16T10:00:00Z' },
  ];
  const cutoff = new Date('2026-12-18T10:00:00Z');

  test('takes the newest release published by the cutoff', () => {
    const checksums = ['x86_64-unknown-linux-gnu-0.14.1', 'x86_64-unknown-linux-gnu-0.14.0'];
    expect(newestUv(cutoff, releases, checksums)).toBe('0.14.0');
  });

  test('passes over a release the pinned setup-uv bundles no checksum of, which it would refuse', () => {
    expect(newestUv(cutoff, releases, ['x86_64-unknown-linux-gnu-0.13.17'])).toBe('0.13.17');
  });

  test('throws when no release will do, rather than call the pin current', () => {
    expect(() => newestUv(cutoff, releases, [])).toThrow(
      'GitHub lists no uv published by 2026-12-18 that the pinned setup-uv has a checksum of.',
    );
  });
});

describe('lockUpdates', () => {
  test('lists the packages uv would update in the lock', () => {
    const stderr = [
      'Resolved 16 packages in 103ms',
      'Update packaging v26.3 -> v26.4',
      'Add tomli v2.4.0',
      'Update pydantic-core v2.50.1 -> v2.50.5',
      '',
    ].join('\n');
    expect(lockUpdates(stderr, 'pytest-given.py.lock')).toEqual([
      { name: 'packaging', current: '26.3', latest: '26.4', file: 'pytest-given.py.lock' },
      { name: 'pydantic-core', current: '2.50.1', latest: '2.50.5', file: 'pytest-given.py.lock' },
    ]);
  });

  test('lists nothing for a current lock', () => {
    const stderr = 'Resolved 16 packages in 111ms\nNo lockfile changes detected\n';
    expect(lockUpdates(stderr, 'pytest-given.py.lock')).toEqual([]);
  });

  test('throws on output that says neither, so a change of its wording is no silent pass', () => {
    expect(() => lockUpdates('error: no network\n', 'pytest-given.py.lock')).toThrow(
      'uv lock did not say what it would update:\nerror: no network',
    );
  });
});

test('outdated keeps the pins that are not at the latest release', () => {
  const pins = [
    { name: 'actions/checkout', current: 'v7.0.1', file: 'ci.yml' },
    { name: 'actions/setup-node', current: 'v7.1.0', file: 'ci.yml' },
  ];
  const latest = new Map([
    ['actions/checkout', 'v7.0.1'],
    ['actions/setup-node', 'v7.2.0'],
  ]);
  expect(outdated(pins, latest)).toEqual([
    { name: 'actions/setup-node', current: 'v7.1.0', latest: 'v7.2.0', file: 'ci.yml' },
  ]);
});

test('listing names an update once, with every file that pins it', () => {
  const update = { name: 'actions/setup-node', current: 'v7.1.0', latest: 'v7.2.0' };
  expect(
    listing([
      { ...update, file: 'ci.yml' },
      { name: 'pnpm', current: '12.24.0', latest: '12.29.0', file: 'package.json' },
      { ...update, file: 'docs.yml' },
    ]),
  ).toBe(
    'actions/setup-node v7.1.0 → v7.2.0 (ci.yml, docs.yml)\npnpm 12.24.0 → 12.29.0 (package.json)',
  );
});
