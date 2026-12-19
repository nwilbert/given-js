// Given.js records one Vitest project per run: the plugin hands its workers one locale and runner
// through the environment, which every project's workers share.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GivenError, UNNAMED_PROJECT } from '@given-js/core/adapter';
import type { TestProject } from 'vitest/node';

// Under the source condition this module is .ts, after the build .js; the runner sits beside it.
export const RUNNER = fileURLToPath(
  new URL(import.meta.url.endsWith('.ts') ? './runner.ts' : './runner.js', import.meta.url),
);

/**
 * The projects whose scenarios a run records: those running Given.js's runner, which the plugin
 * installs, so a project without the plugin keeps Vitest's own. Benchmark projects run no tests.
 */
export function recordingProjects(projects: readonly TestProject[]): TestProject[] {
  return projects.filter(
    ({ config }) =>
      !config.benchmark.enabled && config.runner !== undefined && resolve(config.runner) === RUNNER,
  );
}

export function oneProjectError(names: string[]): GivenError {
  return new GivenError(
    `this config has the projects ${listed(names.map((name) => name || UNNAMED_PROJECT))}. ` +
      'Given.js records one project per run: pick one with vitest --project <name>.',
  );
}

/**
 * The directory under the output that a project's report goes in: its name, when the config offers
 * several projects to pick from, so that runs of each never overwrite one another's report.
 */
export function reportDir(config: ProjectsConfig, name: string): string {
  const several = (config.projects?.length ?? 0) > 0 || (config.browser.instances?.length ?? 0) > 1;
  return several ? projectDir(name) : '';
}

/**
 * The name as written, never a path: what a file name cannot hold on any system is
 * percent-encoded, `%` too, so that no two projects share a directory.
 */
export function projectDir(name: string): string {
  const dir = name
    .replace(/[^\p{L}\p{N}\p{M} ._()[\]+,=@-]/gu, percent)
    // Windows drops a trailing dot or space, and a leading dot makes `.` and `..`.
    .replace(/^[. ]|[. ]$/g, percent);
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(dir)
    ? percent(dir[0] ?? '') + dir.slice(1)
    : dir;
}

// Vitest leaves `projects` unset in a config without, whatever its type says.
interface ProjectsConfig {
  projects?: readonly unknown[];
  browser: { instances?: readonly unknown[] };
}

function listed(names: string[]): string {
  const last = names.at(-1) ?? '';
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${last}` : last;
}

function percent(char: string): string {
  return [...new TextEncoder().encode(char)]
    .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`)
    .join('');
}
