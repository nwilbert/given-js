---
title: Glossary
---

# Glossary

A glossary defines the terms of your domain: the words your team uses for the things and actions it
deals with. Domain-Driven Design calls this shared vocabulary the
[ubiquitous language](https://martinfowler.com/bliki/UbiquitousLanguage.html). Steps and scenario
titles refer to its terms through handles. The report highlights each such word, shows the term's
definition on hover, and lists all terms in a **Glossary** tab that can filter scenarios by term.

A suite has one glossary, kept in Markdown or declared in code:

- **You keep a `GLOSSARY.md`, or want one:** [Markdown glossary](#markdown-glossary), the
  recommended default.
- **You'd rather declare terms next to the tests:** [Code glossary](#code-glossary).
- **Either way, to use a term in a step or a title:** [Term refs](#term-refs).

The rest of the page applies to both: [definitions](#definitions), [kinds](#kinds),
[sections](#glossary-sections) and [avoided words](#avoided-words).

## Markdown glossary

A Markdown glossary is the recommended default: people and agents read the same `GLOSSARY.md`, and
Given.js generates a typed module of term handles from it. Name the file in the
`glossary` option of the Vitest plugin or the Playwright reporter:

```ts
// vitest.config.ts
given({
  output: 'reports/given',
  glossary: { file: 'GLOSSARY.md', format: 'table', generate: 'tests/terms.generated.ts' },
});
```

### Tables

`format: 'table'` reads GFM pipe tables. By default the first column holds the term and the second
its definition. Each override takes a 0-based index or a header name, matched case-insensitively:

```ts
glossary: {
  file: 'GLOSSARY.md',
  format: 'table',
  termColumn: 'Term',
  definitionColumn: 'Meaning',
  kindColumn: 'Kind',
  avoidColumn: 'Avoid',
  generate: 'tests/terms.generated.ts',
}
```

The kind column takes `actor`, `work object` (or `object`) or `activity`, and is read only when you
name it. The avoid column lists [avoided words](#avoided-words), separated by commas. Write term and
kind cells plain: `| Guest |`.

### Term paragraphs

`format: 'paragraph'` reads term paragraphs: `**Order**:` opens a term, its definition follows on
the same or the next line, and an optional `_Avoid_:` line lists its avoided words. Everything else,
`Relationships` and `Flagged ambiguities` sections included, is prose the reader ignores. The format
has no kind.

### The generated module

The module exports `terms`, or the name the `handle` option gives, an object with two handles for each
term. A handle reads the way its key is written: for the term _Cancellation Policy_,
`terms.cancellationPolicy` reads _cancellation policy_, and `terms.CancellationPolicy` reads
_Cancellation Policy_. A misspelled term is a type error, and hovering a handle shows its definition.

```ts
import { terms } from './terms.generated.ts';

When`a ${terms.guest} ${terms.book.s} a ${terms.room}`;
```

- The lowercase key is the usual one, since a step continues a sentence. Acronyms keep their case:
  `terms.llmCall` reads _LLM call_.
- The capitalized key reads as the glossary spells the term, with a capital first letter. Use it at
  the start of a title or for a term that holds a proper name: `terms.MarkdownGlossary` reads
  _Markdown glossary_.
- A key joins the words of the term's name and leaves out everything else, so _S-form_ is
  `terms.sForm`. Two terms that give the same key fail the run: rename one.
- The plugin rewrites the module when Vitest starts and whenever the glossary changes, and the
  Playwright reporter as a run starts. Never edit it: edit the glossary.
- `npx given glossary` writes it without a test run, and `npx given glossary --check` fails when the
  committed copy is stale. Run the check in CI before the tests, which regenerate the module first.
- Exclude the module from your formatter (`*.generated.*` in `.prettierignore`), or the
  plugin rewrites the formatted file at every run.

A Markdown glossary is a closed vocabulary: to add a term, add it to the file. A hand-written
`term('Name')` handle must name a term the glossary has, or the run fails.

## Code glossary

A code glossary declares its terms in a module, which the same option registers with
`glossary: { module: 'tests/language.ts' }`:

```ts
import { glossary } from '@given-js/vitest';

export const pg = glossary();
export const Guest = pg.actor('Guest', 'Person booking accommodation.', { avoid: ['Customer'] });
export const Room = pg.workObject('Room', 'A bookable hotel room.');
export const book = pg.activity('book', 'Reserve a **room** for a stay.');
```

Each declaration returns the term's handle, and test files import the handles they need. A module
that exports two glossaries fails the run. `pg.term('Name')` declares a term the team hasn't
classified yet; it shows an _Undefined_ badge until it gets a definition. The exported `term('Name')`
declares nothing: it refers to a term the glossary has.

## Definitions

A definition renders `**bold**`, `*italic*` and `` `code` ``, and a `<br>` or a newline as a line
break. A bold span is a definition ref: bold another term's name or its S-form, in any case
(`A **Booking** for one **room**`), and the report links it to that term. Use italics for emphasis.

## Term refs

A term ref is a glossary term used in a step or a scenario title. Every handle has four forms; use
the simplest one that fits the sentence. With a generated module, that is the bare handle of the key
that reads right, and `.l` is for a code glossary, whose handles read as declared. A title takes them
in a [template literal](./step-text.md#scenario-titles):

| Form | Example | Renders |
| --- | --- | --- |
| Bare | `${Room}`, `${terms.room}` | the term as declared, _Room_, or as the generated key is written, _room_ |
| Lowercase | `${Room.l}` | _room_, the usual form mid-sentence; acronyms keep their case |
| S-form | `${Room.l.s}`, `${terms.room.s}` | _rooms_: adds -s, -es or -ies to the last word |
| Called | `#!ts ${terms.person('people')}` | any other wording: an irregular form, or an instance like `#!ts terms.organizer('Carol')` |

`.l` and `.s` chain, and apply to the called form too. The Glossary tab lists every called form of
a term under _Other forms_.

## Kinds

Each term is an actor, a work object or an activity, and the report colors its term refs by kind. A
term gets its kind from `pg.actor(…)`, `pg.workObject(…)` or `pg.activity(…)`, or from the kind
column of a table glossary. A term without one stays uncategorized.

The kinds come from [Domain Storytelling](https://nwilbert.github.io/pytest-given/latest/guide/domain-storytelling/),
whose stories pytest-given matches against scenarios. Stories aren't in Given.js yet; once they
are, they will also infer a term's kind from its position in their sentences.

## Glossary sections

A section groups terms. In a Markdown glossary, a term's section is the nearest heading above its
table or term paragraph. The file's only level-1 heading is its title and names no section, nor does
a `Language` or `Terms` heading in a paragraph glossary. In code, declare terms through
`#!ts pg.section('Booking')`, which offers the same declarations. The report shows sections only when
the terms name at least two.

## Avoided words

List the synonyms that titles and steps use in place of a term as avoided words: `{ avoid: ['Customer'] }`
in code, the avoid column, or an `_Avoid_:` line. A parenthesized note after the word, as in
`Reservation (in partner APIs only)`, shows in the report. An avoided word that spells a term of the
same glossary fails the run, and so does an entry that is only a note.

## Examples

- [hotel-booking](https://github.com/nwilbert/given-js/tree/v0.2.0/examples/hotel-booking) declares
  its glossary in code, with sections and avoided words.
- [table-glossary](https://github.com/nwilbert/given-js/tree/v0.2.0/examples/table-glossary) reads a
  Markdown table glossary and narrates through the generated module.

Their reports are on the [Examples](/examples) page.
