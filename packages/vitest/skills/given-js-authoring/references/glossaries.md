# Authoring glossaries

A glossary declares the ubiquitous language your tests speak: actors, work objects and activities,
each with a definition. Steps and scenario titles reference terms through handles. Each reference
renders as a kind-colored word with the definition as a tooltip, and the report's Glossary tab can
filter scenarios by term.

## Two ways to declare a glossary

**A Markdown glossary is the recommended default.** Humans and agents read the same
`GLOSSARY.md`, and the plugin generates a typed module of handles from it:

```ts
// vitest.config.ts
given({
  glossary: {
    file: 'GLOSSARY.md',
    format: 'table',
    avoidColumn: 'Avoid',
    generate: 'tests/pg.generated.ts',
  },
});
```

`format: 'table'` reads GFM pipe tables, `format: 'paragraph'` reads `**Term**:` paragraphs, as
pytest-given's `TableGlossary` and `ParagraphGlossary` do, with the same column options
(`termColumn`, `definitionColumn`, `kindColumn`, `avoidColumn`). The plugin rewrites the module
when Vitest starts and when the glossary changes; `npx given glossary` writes it without a run, and
`npx given glossary --check` fails in CI when the committed copy is stale. Never edit the generated
module: edit the glossary. Keep it out of the formatter's reach (`*.generated.*` in
`.prettierignore`).

```ts
import { Pg } from './pg.generated.ts';

When`${Pg.Guest} ${Pg.book.s} the ${Pg.Room.l}`;
```

The module's keys are the term names as written: `Pg.Guest`, `Pg['Cancellation Policy']`. A
misspelled term is a type error, and hovering a handle shows its definition.

**A code glossary** declares terms where the tests live, in a module the plugin registers with
`glossary: { module: 'tests/language.ts' }`:

```ts
import { glossary } from '@given-js/vitest';

export const pg = glossary();
export const Guest = pg.actor('Guest', 'Person booking accommodation.', { avoid: ['Customer'] });
export const Room = pg.workObject('Room', 'A bookable hotel room.');
export const book = pg.activity('book', 'Reserve a room for a stay.');
```

Either way, **give the language a public home**: one module the test files import their handles
from. **One glossary per suite.**

## Using terms in narration

Every handle offers the same forms. Pick the simplest that gives the word you need:

- **Bare handle:** `${Pg.Room}` renders the term's canonical text.
- **`.l`:** the canonical text in lowercase, the usual form in the middle of a sentence. Acronyms
  keep their case.
- **`.s`:** the S-form. `Pg.Room.s` renders _Rooms_, `Pg.book.s` _books_; it chains with `.l`.
  It only adds -s, -es or -ies to the last word.
- **Called:** `Pg.person('people')` supplies any other wording: an irregular plural, another
  inflection, or a concrete instance. `.l` and `.s` work on it too.

A Markdown glossary is a closed vocabulary: to add a term, add it to the file. A hand-written
`term('Name')` handle must name a term the glossary has, or the run fails.

## Naming terms

- **Term names are natural language, not class names** (`Markdown glossary`, not
  `MarkdownGlossary`).
- **Renaming or removing a term is a code change.** Its handle changes, so every reference breaks
  until you update it, which the type checker shows for a generated module. Rename the
  implementation too. Adding a term is always safe.

## Sections and avoided words

- **A section groups terms.** In a Markdown glossary, a term's section is the nearest heading above
  its table or paragraph. In code, `pg.section('Booking')` offers the same declarations.
- **List the synonyms titles and steps use in place of a term as avoided words**: an avoid column,
  an `_Avoid_:` line, or `{ avoid: [...] }` in code.

## Keeping the glossary honest

- **Don't dilute the glossary.** A term deserves its row when the team really uses the word. Never
  add a term just to get more term refs, and never without asking the user.
- **A glossary is read as a whole.** One too long to read in one sitting probably covers more than
  one bounded context. Raise that with the user.
- **A glossary names concepts and avoids implementation details.** A behavior that defines a term
  makes a claim: back it with a scenario.
- **A term that nothing references is normal.** A glossary documents the domain, not the suite's
  coverage.
- **In a definition, a bold span is a definition ref** to another term: `A **Booking** for one
**room**`.
