# Glossary and tag hygiene

- A **term nothing references** (the opt-in `dead-term` lint rule) is a finding only when it describes behavior nobody implemented:
  then it misleads. First check whether a test without `scenario()` covers the row's behavior, or a
  step uses the term as plain text. If so, mark the test with `scenario()` or add the term ref.
  Otherwise, deleting the term is as often the fix as adding a reference. Don't accept references
  invented just to use a term. A term that is real vocabulary but that no scenario narrates is
  **not** a finding: the glossary documents the domain, not the suite's coverage.
- **Dilution** is the opposite finding: a row nobody would miss, such as a concept listed twice under
  two names, or a term added only to render as a term ref. A small, precise glossary is better than
  one that just looks impressive.
- **Implementation detail** in a term or definition is a finding: which component handles the term,
  where a screen or report shows it, how the code stores it. That belongs in the docs. A definition
  keeps only the behavior that defines the term.
- A **missing definition ref** is a finding: a definition whose meaning rests on another term, where
  that term's first mention is not bold, so the report doesn't link it. A bold span that names no
  term is the opposite finding: it renders as plain bold, so ask for italics or the term's name. A
  passing mention of a common term such as _term_ or _glossary_ is not a finding. The
  `unresolved-definition-ref` lint rule catches the bold span; nothing catches the missing one.
- A **missing term** is a word that recurs across titles and steps for one domain concept but has no
  glossary row. Check first whether the glossary has the concept under another name; then the
  finding is drift (layer 2). Otherwise propose the term with a draft definition, and leave adding it
  to the user.
- A **missing avoided word** is a finding: titles or steps use a well-known synonym in place of a
  term, and the term lists no avoided words. Propose the synonym as an avoided word, so the
  `avoided-word` lint rule flags it from then on.
- An **oversized glossary** is a structural finding. A glossary only works when it is read as a
  whole, so one too long to read comfortably in one sitting probably covers more than one bounded
  context. Raise it as a design question: a suite supports only one glossary, so splitting by
  context means splitting the suite. Don't reduce the size by removing good terms.
- A **tag that repeats a term**, which the `tag-shadows-term` lint rule reports, is fixed by
  removing the tag. Tags carry only what the glossary can't
  (behavior, mechanism), so having few tags is no finding. A tag missing from some of the scenarios
  it describes is a finding, because filtering by it misses them. A work-item tag (`ticket/…`,
  `spec/…`) is the exception: it marks only what one piece of work added.
- A **hand-edited generated module** is a finding: edits to the generated `Pg` module are
  overwritten at the next run. Edit the glossary instead.
