# Report JSON shape

A run writes one `report.json` with five top-level keys: `$schema`, `metadata`, `scenarios[]` (one
entry per `scenario()` test, a `test.for`'s cases grouped into one), `glossary` (`null` without one)
and `stories[]`, which Given.js leaves empty. The JSON Schema at the `$schema` URL lists every field
and its type. This page holds what the field names don't say.

A delta JSON (`metadata.kind` is `"delta"`, not `"report"`) is no report: `npx given delta <file>`
renders it.

## Scenarios and steps

- **A scenario's `id` is its test file, its `describe` titles and its title**, joined with `>`
  (`tests/cart.test.ts > checkout > An empty cart is refused`). Retitling a test therefore changes
  its `id`. A `test.for`'s title is the one in the source, `$col` placeholders included.
- **A grouped scenario's cases share its `id`.** Each case's `id` (`named(…)`'s, or one made from its
  values), `node_id` and status are in `parameters.cases[]`. The steps come from a case that passed.
- **A `groupCases: false` scenario names its one case in `case_identity`**: `{id, node_id}`, `null` on
  any other scenario. Two such scenarios of one test share an `id`. What tells every scenario apart
  is its _scenario identity_: `case_identity.node_id` where there is one, `id` otherwise.
- **`slug`** is what `#scenario=<slug>` in the HTML report addresses the scenario by, unique within
  the report.
- **`suite` is a list of segments, outermost first**: the test file's directories, its name, then the
  `describe` titles.
- **`status` is `passed`, `failed`, `error`, `skipped` or `xfailed`.** `error` means a hook or fixture
  failed in setup or teardown, so the test reached no verdict; a failure in the test body is
  `failed`. `xfailed` is a `test.fails` that failed as expected. A grouped scenario rolls its cases
  up: `failed`, then `error`, then `xfailed`, then `passed`, and `skipped` only when every case is.
- **On a grouped scenario, `error` and `reason` are always `null`**, even when it failed or skipped.
  They are in each case's `parameters.cases[].error` and `.reason`. A step has no status or error.
- **An `error` is the test's first; `error.further` lists the ones after it**, such as those of
  `expect.soft`.
- **`narration.text` keeps its `**`, `*` and `` ` `` markers as written**, so strip them before you
  search for words. In a grouped scenario, the title and the steps hold the template
  (`the drink costs {price} euros`), not one case's text.
- **A parameter cell depends on its column's `kind`.** A case's `values` follow the order of
  `parameters.columns`. A `param` cell is the row's value as text, so a filter compares it to `"1"`,
  not `1`; only a Boolean stays a JSON Boolean. A `derived` cell is the value the case rendered for a
  local. An `attachment` cell is a `{label, content, content_type}` object. A cell is `null` for a
  case without a value.

`narration.parts[]` holds a text in structured form. Match a part by its keys, not by position:

- `{value}`: plain text.
- `{rendered}`: a substitution's value, the same in every case.
- `{term_id, display}`: a term ref.
- `{name, column_id, literal, phrases}`: a placeholder for a parameter column. `literal` means
  `literal(…)` shows the value's exact characters. One with `phrases` (`{true, false}`) words a
  Boolean.

Term IDs are slugs: the name in lowercase, with each run of other characters replaced by `-`
(`Late fee` becomes `late-fee`). A term's `kind` is `actor`, `activity`, `object` or `null`. Its
`definition` is `null` or `{text, parts}`, whose `{term_id, display}` parts are the terms it names.

## Recipes

```bash
# All scenario titles with status and location
jq -r '.scenarios[] | .status + "  " + .narration.text
       + " — " + .source.relpath + ":" + (.source.line|tostring)' report.json

# Failing and erroring scenarios with the message. A grouped scenario's
# `.error` is null; its failures live per case, so read both
jq -r '.scenarios[] | select(.status == "failed" or .status == "error")
       | .narration.text + ": "
       + (.error.message
          // ([.parameters.cases[]? | select(.status == "failed" or .status == "error")
              | "[" + .id + "] " + .error.message]
             | join("; ")))' report.json

# Expected failures: planned behavior not yet working
jq -r '.scenarios[] | select(.status == "xfailed") | .narration.text' report.json

# Scenarios whose title or step text has some words, Markdown markers stripped
jq -r '.scenarios[] | select([.. | .narration?.text? // empty | gsub("[*`]"; "") | ascii_downcase]
       | any(contains("late fee")))
       | .narration.text' report.json

# Scenarios whose narration names a term, at any step depth
jq -r '.scenarios[] | select([.. | .term_id? // empty] | index("waitlist"))
       | .narration.text' report.json

# Scenarios by tag, or by a tag prefix (`ticket/ABC-123` nests under `ticket`)
jq -r '.scenarios[] | select(.tags | index("validation")) | .narration.text' report.json
jq -r '.scenarios[] | select(.tags | any(startswith("ticket/"))) | .narration.text' report.json

# Every term with its definition
jq -r '.glossary.terms[]? | select(.definition) | .canonical + ": " + .definition.text' report.json

# The terms one term's definition names
jq -r '.glossary.terms[]? | select(.id == "booking") | .definition.parts[]?
       | select(.term_id) | .term_id' report.json

# One case's attachment payloads
jq -r '.scenarios[] | select(.parameters) | .parameters as $p
       | $p.cases[0].values | to_entries[]
       | select(.value | type == "object")
       | $p.columns[.key].name + ": " + .value.content' report.json

# Each scenario's identity, the key a citation and the delta use, with its slug
jq -r '.scenarios[] | (.case_identity.node_id // .id) + "\t" + .slug' report.json
```
