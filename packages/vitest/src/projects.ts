// Given.js records one Vitest project per run: the plugin hands its workers one glossary, locale and
// runner through the environment, which every project's workers share.
import { GivenError } from '@given-js/core';

export function oneProjectError(names: string[]): GivenError {
  return new GivenError(
    `Given.js: this config has the projects ${listed(names)}. ` +
      'Given.js records one project per run: pick one with vitest --project <name>.',
  );
}

/** The directory a project's report goes in, under the output: one plain name, never a path. */
export function projectDir(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]+/g, '-');
}

function listed(names: string[]): string {
  const last = names.at(-1) ?? '';
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${last}` : last;
}
