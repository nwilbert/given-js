---
name: given-js-citing
description: Use when `npx given citations check` reports a citation finding, or when citing Given.js scenarios, tags or glossary terms from a Markdown document such as a design spec
---

# Citing Given.js scenarios

A **citation** is a Markdown link into the HTML report, led by a status glyph — `✅` passed, `❌`
failed, `⚠️` error, `🟠` skipped (for a term: no scenario yet), `🔵` expected failure, `❓` not in the
report — and, for a tag or term, followed by a summary:

    ✅ [An empty cart is refused](https://example.org/report.html#scenario=tests/cart.test.ts%20%3E%20An%20empty%20cart%20is%20refused)
    🔵 [spec/checkout](https://example.org/report.html#tag=spec/checkout) (5 ✅ · 2 🔵)

A **narrated citation** is a scenario citation written as a `<details>` block, its `<summary>` holding
the glyph and link and its body the scenario's narration. A **defining citation** is a term citation
written the same way, its body the term's definition. A **plain report link** has no glyph: it keeps
its own wording and claims only that its target exists.

`npx given citations check <documents> --report <report.json>` verifies every report link.
`citations update` (same arguments) fixes what the first triage row lists, and exits 1 while other
findings remain. Both commands:

- **run through uv**, which has to be installed.
- **need the report of a run of the whole suite.** Always name it with `--report`. A target the run
  left out counts as gone, and `vitest -t` turns the scenarios it leaves out into skipped ones.
- **recognize a report link by its URL:** the one the plugin's `reportUrl` option stores in the report,
  or the one `--report-url` names. A relative link counts only with `--report-path`, the HTML report's
  place in the repository.
- **exit 2** when they have neither a URL nor a path, or when no document links the report: check the
  URL and path first.

## Triage

| Citation finding                                                                                                                            | What to do                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stale glyph, text, narration or definition; stale or missing summary; an opening tag without `markdown="1"`; slug or `[case]` in a fragment | Run `npx given citations update`.                                                                                                                                                                                       |
| Cited target fails                                                                                                                          | The document claims what doesn't hold now. Fix the code, or, if the claim itself is outdated, tell the human: the prose is theirs.                                                                                      |
| Summary after a scenario citation                                                                                                           | Delete it, unless the author wrote it as prose — then reword it so it no longer reads as a summary.                                                                                                                     |
| A tag citation "takes no narration"                                                                                                         | Rewrite it as a one-line citation: only a scenario has a narration.                                                                                                                                                     |
| Mistyped citation                                                                                                                           | Fix the fragment to `#scenario=<slug>`, `#tag=<tag>` or `#view=glossary&term=<id>`, or drop the glyph if a plain link is meant. For a `<details>` block, match the shape under [Writing citations](#writing-citations). |
| Target not in the report                                                                                                                    | Rule out the report first: a partial run loses many targets at once. Otherwise the test was most likely retitled or moved, since its title and file are its ID. Follow [references/repair.md](references/repair.md).    |

## Finding what cites a scenario

`citations check --list` prints every report link with its findings under it.
`--covering '<scenario id>'` (repeatable) keeps the links that may cite that scenario: its own
citations, those of a tag or term that counts it, and every link it can't resolve. Take the `id` from
the report and quote it: it holds spaces and `>`, which a shell reads as a redirection. Run `update`
first; once `check` is clean, the list is exact. An ID the report lacks, such as a retitled test's old
one, exits 2.

## Writing citations

Citations are optional. A document such as a spec uses them to tie its prose to the code and to show
the rules it describes at work. Cite only where the user asks. Where a passage cites:

- The cited scenario must not contradict the prose that cites it.
- The citations cover all the logic the passage describes: every case, not just one. A claim no test
  can show stays uncited. Tell the user, rather than citing a scenario that only looks related.
- If the project has a glossary, the passage uses its terms as the cited scenarios do.

Write a placeholder — a typed `?` glyph, empty text and the scenario's `slug` from the report — and
let `update` fill it, which also replaces the slug with the encoded ID:

    ? [](https://example.org/report.html#scenario=cart/an-empty-cart-is-refused)

Don't write the ID into the link yourself: its spaces and `>` break the Markdown link unless they are
percent-encoded. Choose the target as in a [repair](references/repair.md), not by its title.

- Narrate a scenario where the document states the behavior it demonstrates: a reader sees its steps,
  and a diff shows them change. A one-line citation only points at it.
- To narrate, write this block after a blank line, with no other attribute on the `<a>`:

      <details markdown="1">
      <summary>? <a href="https://example.org/report.html#scenario=cart/an-empty-cart-is-refused"></a></summary>


      </details>

  `update` fills the body and rewrites it whole from then on, so write your own prose outside the
  block. Keep formatters off it (Prettier: `<!-- prettier-ignore-start -->` …
  `<!-- prettier-ignore-end -->`).

- To fold a term's definition under its citation, write the same block with
  `<a href="…#view=glossary&term=<id>">`.
- Write the glyph and link bare: `**✅**` or `*[…](…)*` no longer reads as a citation.
- On a versioned docs site, link the report relatively (`../examples/report.html#tag=…`) and pass
  `--report-path`, so each version's page opens its own report.
- To cite a piece of work as a whole, give it one tag (`spec/<slug>`) and cite that. Link a broad area
  tag or an everyday term with a plain report link: every later scenario would change its summary,
  and any failure marks it `❌`.
- Link a scenario whose title holds a per-run value, such as a temporary path, with a plain report
  link: its citation would be stale on every run.

_These files ship in the `@given-js/vitest` package: change them there. Edits to a project's installed
copy or pnpm link are lost when the package is upgraded or the skills are reinstalled, so keep a
project's own conventions in its instructions file._
