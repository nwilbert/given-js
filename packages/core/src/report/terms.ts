import { GivenError } from '../errors.ts';
import { resolveName } from '../glossary/read.ts';
import type { Glossary, NarrationTermRef } from '../schema.ts';

/** Turns a recorded term into the report's term ref, or fails the run. */
export type TermResolver = (name: string, display: string, where: string) => NarrationTermRef;

export function termResolver(glossary: Glossary | null): TermResolver {
  return (name, display, where) => {
    if (!glossary) {
      throw new GivenError(
        `Given.js: a step names the term '${name}', but no glossary is configured: given({ glossary: { file: … } }) or given({ glossary: { module: … } }).`,
      );
    }
    const term = resolveName(glossary, name);
    if (!term) {
      throw new GivenError(
        `Given.js: ${where} names the term '${name}', which the glossary does not have.`,
      );
    }
    return { term_id: term.id, display };
  };
}
