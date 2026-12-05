# Glossary and tag hygiene

- A **term nothing references** is a finding only when it describes behavior nobody implemented:
  then it misleads. First check whether a test without `scenario()` covers the row's behavior, or a
  step uses the term as plain text. If so, add the scenario or the term ref. Otherwise, deleting the
  term is as often the fix as adding a reference. Don't accept references invented just to use a
  term. Real vocabulary that no scenario narrates is **not** a finding: the glossary documents the
  domain, not the suite's coverage.
- **Dilution** is the opposite finding: a row nobody would miss, such as a concept listed twice under
  two names or a term added only to render as a term ref. A small, precise glossary is better than
  one that just looks impressive.
- **Implementation detail** in a term or definition is a finding: which component handles the term,
  where a screen shows it, how the code stores it. A definition keeps only the behavior that defines
  the term.
- A **missing definition ref** is a finding: a definition whose meaning rests on another term, where
  that term's first mention is not bold, so the report doesn't link it.
- A **missing term** is a word that recurs across titles and steps for one domain concept but has no
  glossary row. Check first whether the glossary has the concept under another name; then the finding
  is drift. Otherwise propose the term with a draft definition, and leave adding it to the user.
- A **missing avoided word** is a finding: titles or steps use a well-known synonym in place of a
  term, and the term lists no avoided words. Propose the synonym as an avoided word.
- An **oversized glossary** is a structural finding: one too long to read in one sitting probably
  covers more than one bounded context. Raise it as a design question.
- A **tag that repeats a term** is fixed by removing the tag. Tags carry only what the glossary can't
  (behavior, mechanism), so having few tags is no finding. A tag missing from some of the scenarios it
  describes is a finding, because filtering by it misses them.
- A **hand-edited generated module** is a finding: edits to `pg.generated.ts` are overwritten at the
  next run. Edit the glossary instead.
