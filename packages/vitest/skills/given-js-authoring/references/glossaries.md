# Authoring glossaries

A glossary declares the ubiquitous language your tests speak: actors, work objects and activities,
each with a definition. Steps and scenario titles reference terms through handles. Each reference
renders as a kind-colored word with the definition as a tooltip, and it feeds the report's Glossary
tab, which can filter scenarios by term.

## Two ways to declare a glossary

**A Markdown glossary is the recommended default.** Humans and agents read the same
`GLOSSARY.md`, and the plugin, or the Playwright reporter with the same option, generates a typed
module of term handles from it:

```ts
// vitest.config.ts
given({
  output: 'reports/given',
  glossary: { file: 'GLOSSARY.md', format: 'table', generate: 'tests/terms.generated.ts' },
});
```

`format: 'table'` reads GFM pipe tables. By default, the first column holds the term and the second
its definition. Each override takes a 0-based index or a header name (case-insensitive):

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

The kind column takes `actor`, `work object` (or `object`), or `activity`. The avoid column lists
avoided words, separated by commas. Write term and kind cells plain: `| Guest |`.

**`format: 'paragraph'` reads term paragraphs:** `**Order**:` opens a term, its definition follows
on the same or the next line, and an optional `_Avoid_:` line lists its avoided words. Everything
else, the `Relationships` and `Flagged ambiguities` sections included, is prose the reader ignores.
The format has no kind.

A definition renders `**bold**`, `*italic*` and `` `code` ``, and a `<br>` or newline as a line
break; `__bold__` shows as written.

**In a definition, a bold span is a definition ref.** Bold another term's canonical name or S-form,
in any case (`A **Booking** for one **room**`), and the report renders it as a term ref. Use italics
for emphasis and a code span or quotes for an example word.

**The generated module** exports `terms` (the `handle` option names another), an object with two
handles for each term, each reading the way its key is written: `terms.cancellationPolicy` reads
_cancellation policy_, `terms.CancellationPolicy` reads _Cancellation Policy_. A key joins the words of
the name and leaves out everything else (_S-form_ is `terms.sForm`), and two terms that give the same
key fail the run. A misspelled term is a type error, and hovering a handle shows its definition. Never
edit the module: edit the glossary.

- The plugin rewrites the module when Vitest starts and whenever the glossary changes, the
  Playwright reporter as a run starts. Each runner's module imports its handles from its own
  adapter, so a project with both gives each its own `generate` path.
- `npx given glossary` writes it without a test run, and `npx given glossary --check` fails when the
  committed copy is stale. Run the check in CI before the tests, which regenerate the module first.
- Keep the module out of the formatter's reach (`*.generated.*` in `.prettierignore`), or the plugin
  rewrites the formatted file at every run.

**A code glossary** declares terms where the tests live, in a module the plugin registers with
`glossary: { module: 'tests/language.ts' }`:

```ts
import { glossary } from '@given-js/vitest'; // or '@given-js/playwright'

export const pg = glossary();
export const Guest = pg.actor('Guest', 'Person booking accommodation.', { avoid: ['Customer'] });
export const Room = pg.workObject('Room', 'A bookable hotel room.');
export const book = pg.activity('book', 'Reserve a room for a stay.');
```

Each declaration returns the term's handle. Test files import the handles they need.

Either way, **give the language a public home.** The generated module or the code glossary is the
suite's ubiquitous language, not a private helper: one module with a public name, which the test
files import their handles from. **One glossary per suite:** the plugin takes one, and a code
glossary module that exports two fails the run.

## Using terms in narration

Every handle offers the same four forms, in step text and, as term tokens, in scenario titles. Pick
the simplest form that gives the word you need:

- **Bare handle:** `${terms.room}` renders _room_, the usual form in the middle of a sentence, and
  `${terms.Room}` renders _Room_, for the start of a sentence or a term that holds a proper name
  (`terms.MarkdownGlossary`). Acronyms keep their case (`terms.llmCall` renders _LLM call_). A code
  glossary's handle renders the term as declared. In a title: `{@Room}`, as the glossary spells it.
- **`.l`:** `${Room.l}` renders a code glossary's term in lowercase, as the generated module's
  lowercase key does by itself. In a title: `{@Room.l}`.
- **`.s`:** the S-form. `terms.room.s` renders _rooms_ and `terms.book.s` renders _books_. It chains
  with `.l` (`Room.l.s` renders _rooms_). It only adds -s, -es or -ies to the last word; anything else
  (_people_, _checks in_) needs the called form. In a title: `{@Room.l.s}`.
- **Called:** `terms.search('searches for')` supplies any _other_ wording: an irregular plural
  (`terms.person('people')`), another inflection, or a concrete instance (`terms.organizer('Carol')`). The
  Glossary tab lists them all under _Other forms_. `.l` and `.s` work on it too. In a title:
  `{@Organizer:Carol}`.

A Markdown glossary is a **closed vocabulary**: to add vocabulary, add it to the file. A
hand-written `term('Name')` handle must name a term the glossary has, or the run fails.

## Naming terms

- **Term names are natural language, not class names.** Name the concept the way a person would say
  it (`Markdown glossary`, `Clause part`). A one-word term may match its class name only when the
  class name is already the natural word. A multi-word camel-case name never is.
- **Renaming or removing a term is a code change, not just a doc edit.** A term's slug is its key:
  the name in lowercase, with each run of non-alphanumeric characters replaced by `-`. So
  `Term ref` and `TermRef` are _different_ keys. A rename changes the term's handle, so every
  reference breaks until you update it, which the type checker shows for a generated module. A
  citation of the term names the old slug too, so `pytest-given citations check` reports it missing
  until you edit its fragment. Rename the implementation too: if the code keeps the old name, you
  create exactly the language drift the vocabulary rule forbids (see [scenarios.md](scenarios.md)).
  Adding a term is always safe.

## Sections and avoided words

- **A glossary section groups terms.** In a Markdown glossary, a term's section is the nearest
  heading above its table or term paragraph. The file's only level-1 heading is its title and names
  no section, nor does a `Language` or `Terms` heading in a paragraph glossary. In code, declare
  terms through `pg.section('Booking')`, which offers the same declarations. The report shows
  sections only when the terms name at least two.
- **List the synonyms that titles and steps use in place of a term as avoided words:**
  `{ avoid: ['Customer'] }` in code, an avoid column, or an `_Avoid_:` line. A parenthesized note
  after the word (`Reservation (in partner APIs only)`) shows in the report. An avoided word that
  spells a term of the same glossary fails the run, and so does an entry that is only a note.

## Kinds

Each term is an actor, an activity or a work object. A term gets its kind explicitly: through
`pg.actor(…)`, `pg.activity(…)` or `pg.workObject(…)`, or through a `kindColumn` in a table
glossary. `kindColumn` is opt-in: a column headed "Kind" is ignored unless you name it. A term
without a kind stays uncategorized (grey) until stories arrive, which will infer kinds from where a
term stands in their sentences.

`pg('foo')` declares a term the team hasn't classified yet. It goes into the _Uncategorized_ kind
group, and shows an _Undefined_ badge until someone writes a definition. Treat this as a place to
sort terms later, not a place to leave them.

## Keeping the glossary honest

- **Don't dilute the glossary.** A term deserves its row when the team really uses the word: someone
  would look it up, and its meaning is specific to the domain. Never add a term just to get more
  term refs, and never without asking the user. A generic word stays plain text. When a row doesn't
  deserve its place, delete it instead of inventing a reference to it.
- **Watch the size. A glossary is read as a whole, never in samples.** Reading every term in one
  pass is how you notice a near-duplicate before you add it. A glossary too long to read comfortably
  in one sitting probably covers more than one bounded context. Raise that with the user as a design
  question: one glossary per context means splitting the suite too.
- **A glossary names concepts and avoids implementation details.** Which component handles a term,
  where a screen or report shows it and how the code stores it belong in the docs. A behavior that
  does define the term, such as "must be unique" or "produces no step", makes a claim and is part of
  the spec. Back it with a scenario, and update the row when the behavior changes.
- **A term that nothing references is normal.** A glossary documents the domain, not the suite's
  coverage. If a plain test already shows a term's behavior, mark that test with `scenario()`. If a
  step uses the term as plain text, add the term ref.
