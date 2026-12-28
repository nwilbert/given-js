# API

`@given-js/vitest` exports the authoring API; `@given-js/vitest/plugin` exports the plugin.
`@given-js/playwright` exports the same API with the differences below it, and
`@given-js/playwright/reporter` the reporter.

## Exports

| Export                  | Use                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Given`, `When`, `Then` | A step line: ``Given`a printed receipt`;``, or `When('plain text')`. Each returns nothing.                                                                                                                                                                                                                                                                      |
| `scenario`              | `scenario({ tags, rows, groupCases })` returns test options marking a test as a scenario. `tags` is a string or a list of them. `rows` is the array its `test.for` takes, required there. Spread to combine: `{ ...scenario(), timeout: 10_000 }`. Call it in each test's own options: one no test call takes, such as one bound to a variable, fails its file. |
| `named`                 | `named('case-id', row)` gives a row a custom case ID and returns the row.                                                                                                                                                                                                                                                                                       |
| `attach`                | `attach(label, content, { contentType })` attaches to the open step: a string as text, a `Uint8Array`, `Buffer` or `ArrayBuffer` as an image, anything else as JSON. See below.                                                                                                                                                                                 |
| `fmt`                   | `fmt(value, options \| (value) => string)` renders a substitution with `Intl` options or a function.                                                                                                                                                                                                                                                            |
| `literal`               | `literal(value)` shows a substitution's exact characters, quotes included.                                                                                                                                                                                                                                                                                      |
| `term`                  | `term('Name')` is a hand-written handle for a glossary term; `term('Name', 'name')` reads as its second argument.                                                                                                                                                                                                                                               |
| `glossary`              | `glossary()` starts a code glossary: `.actor`, `.workObject`, `.activity`, `.term`, `.section`.                                                                                                                                                                                                                                                                 |

An image attached with `attach`:

- is a PNG, JPEG, GIF or WebP, told by its bytes. `{ contentType: 'image/svg+xml' }` says that a string
  or bytes hold an SVG. Any other bytes and an empty SVG throw.
- is never a path or a promise. Pass `readFileSync(path)`, `await page.screenshot()` or
  `await blob.arrayBuffer()`. A promise and a `Blob` throw.
- is a file in `report.json.attachments/` beside `report.json`, so move the two together.
  `npx given report … --embed-attachments` puts the images into the HTML instead. A committed report
  needs `**/*.attachments/** -text` in `.gitattributes`, or Git may break an SVG's hash.

Types: `ScenarioOptions`, `StepTag`, `TermHandle`, `TermRef`, `TermOptions`,
`CodeGlossary`, `GlossarySection`, `Declare`, `Format`, `Formatted`, `Literal`, `ImageType`.

## Under Playwright

- `test` is Playwright's own with one automatic fixture added: import it from
  `@given-js/playwright`.
- `scenario({ tags, groupCases, row })` returns Playwright's test details, a `tag` and an
  `annotation`; `row` names the row a test of a loop runs.

## Step text

A substitution in a step's template records:

- `${euros}`: a value; a bare name that is a row key becomes a column.
- `${served ? 'is served' : 'is refused'}`: a phrase pair, when the test is a bare name and both
  branches are string literals.
- `${fmt(price, { minimumFractionDigits: 2 })}`: a formatted value.
- `${literal(name)}`: a value shown with its exact characters.
- A name in parentheses or under `as`, `satisfies` or `!` counts as bare: `${euros as number}`.
- `${terms.guest}`, `${terms.Guest}`, `${terms.guest.s}`, `${terms.guest('Alice')}`: a term ref. A code
  glossary's handle also takes `.l`: `${Guest.l}`.

Values render with one printer: strings as they are, numbers and Booleans as `String()` writes
them, `null` and `undefined` by name, a `Date` as its ISO string, anything else through Node's
`util.inspect`.

## The plugin and the reporter

The Playwright reporter takes the same options, with paths relative to its config.

```ts
given({
  output: 'reports/given', // or GIVEN_OUTPUT; without either, nothing is written
  title: 'My Suite',
  reportUrl: 'https://example.com/report', // where the published report lives
  locale: 'en-US', // for fmt's Intl options
  formats: ['html'], // also rendered next to report.json, through uv, which has to be installed
  glossary: { file: 'GLOSSARY.md', format: 'table', generate: 'tests/terms.generated.ts' },
  // or a code glossary: glossary: { module: 'tests/language.ts' }
  lint: { enabled: true, rules: { 'dead-term': 'warn' }, ignore: [] }, // or GIVEN_LINT; see lint.md
});
```

## The `given` command

- `npx given <report|citations|delta> …` runs pytest-given's command of that name, through uv.
- `npx given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]` writes or
  checks the generated glossary module of each Vitest and Playwright config it finds that generates
  one, or of the one `--config` names. `--configLoader` is Vitest's own option: pass the one the project's test command
  passes.
- `npx given skills install [--dest <dir>] [--check]` installs these skills, into `.claude/skills`
  by default.
