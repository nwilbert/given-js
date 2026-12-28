import { GivenError } from './errors.ts';
import { printValue } from './printer.ts';

/** What `scenario({ tags })` takes as a list; types hold it to strings, and JavaScript to nothing. */
export function tagList(tags: unknown = []): string[] {
  const list: unknown[] = Array.isArray(tags) ? tags : [tags];
  if (list.every((tag) => typeof tag === 'string')) return list;
  throw new GivenError(
    `scenario({ tags }) takes a string or a list of them; got ${printValue(tags)}.`,
  );
}
