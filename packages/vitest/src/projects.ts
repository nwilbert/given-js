// Given.js records one Vitest project per run: the plugin hands its workers one glossary, locale and
// runner through the environment, which every project's workers share.
import { GivenError } from '@given-js/core';
import type { TestProject } from 'vitest/node';

/** The projects whose scenarios a run records: Vitest's benchmark projects run no tests. */
export function recordingProjects(projects: readonly TestProject[]): TestProject[] {
  return projects.filter((project) => !project.config.benchmark.enabled);
}

export function oneProjectError(names: string[]): GivenError {
  return new GivenError(
    `Given.js: this config has the projects ${listed(names.map((name) => name || '(unnamed)'))}. ` +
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

/** One plain name, never a path. */
export function projectDir(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]+/g, '-');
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
