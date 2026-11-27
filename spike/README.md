# Phase 1 spikes 1 and 4

Throwaway code for spikes 1 and 4 of
[the integration design](../docs/specs/proposed/2026-11-22-typescript-integration-design.md#spikes),
run on Vitest 5.1.2, Vite 8.4.0, Node.js 26.13 and Windows 11. Nothing here ships.

## Spike 1: source reading under Vitest

`source-reading/probe.ts` takes each step's call site four ways and parses the original file with
`oxc-parser` 0.160.0 to find the tagged template there. Its cases cover TypeScript and plain
JavaScript test files: a `beforeEach` step, types on the step's line, lines that the transform
removes, multi-line templates, `€`, emoji and CJK before a step on its line, the same text at two
call sites, ``.Then`…` `` chains, a helper in another module, a loop and `test.for`. That is 44 calls.

```bash
SPIKE_MODE=forks pnpm exec vitest run --config spike/source-reading/vitest.config.ts
SPIKE_MODE=native SPIKE_NATIVE=1 pnpm exec vitest run --config spike/source-reading/vitest.config.ts
node spike/source-reading/summarize.ts
```

Call sites the parsed file located correctly:

| Mode | Raw V8 frame | `module.findSourceMap` | `util.getCallSites({ sourceMap: true })` | Stack text |
|---|---|---|---|---|
| Vite module runner (default), forks | 1/44 | 0/44, no map | 1/44 | **44/44** |
| the same, Node's source maps switched on in a setup file | 1/44 | 0/44, no map | 1/44 | **44/44** |
| threads, vmForks (Node's maps on) | 1/44 | 0/44 | 1/44 | **44/44** |
| `experimental.viteModuleRunner: false` | **44/44** | 0/44, `?vitest=` in the URL | **44/44** | **44/44** |
| `node:test`, Node 26 type stripping (12 calls) | **12/12** | 0/12 | **12/12** | **12/12** |
| Playwright Test 1.65.1 (17 calls) | 0/17 | 0/17 | 0/17 | **17/17** |

- **Under Vite's module runner**, Vitest evaluates each module with `vm.runInThisContext` and maps
  frames in Vite's own `Error.prepareStackTrace` interceptor. Node never registers those maps, even
  with `module.setSourceMapsSupport(true)` before the test files load. A structured frame carries
  the transformed position. Even a `.js` file is off by two lines, from Vite's import rewriting.
  The only public route to the original position is the `stack` text, which Vite's interceptor
  writes. Vitest reads its own task locations the same way (`findTestFileStackTrace`).
- **Under the native module runner**, Node strips types in place, so the raw frame is already the
  original position, and the stack text agrees with it.
- **Other runners agree.** `node:test` strips types in place, as Vitest's native runner does. Playwright Test transforms files with Babel and maps stack traces in its own `Error.prepareStackTrace`, as Vite does, so only the stack text is right there. `cases-other/` holds both suites:
  `SPIKE_MODE=node-test node --test spike/source-reading/cases-other/steps.node.test.ts` and
  `SPIKE_MODE=playwright pnpm exec playwright test --config spike/source-reading/playwright.config.ts`.
- **One reader serves all of them.** It captures one frame (`Error.stackTraceLimit = 1`) with
  `Error.captureStackTrace(holder, Step)`, reads `file:line:column` from the last line of the
  `stack` text (a path or a `file://` URL, with Vitest's `?vitest=` query dropped), takes the
  innermost `TaggedTemplateExpression` containing that offset, and checks its quasis against
  `strings.raw`. V8's columns and oxc-parser's offsets are both UTF-16, so `€`, emoji and CJK
  before a step need no conversion.
- **The `scenario(…)` call** maps the same way. Its enclosing `test` or `test.for` call yields the
  title as declared (`paying $euros`). A template literal title without holes reads as a
  `TemplateLiteral`, not a `Literal`.

**Cost.** `generate-bulk.ts` writes 40 files with 59 tests each (49 tests of 3 steps and one
`test.for` of 10 rows with 2 steps): 2,360 tests, 5,960 call sites and 6,680 step calls. The
figures are the means of three runs on 16 cores, with `reader.ts`:

| Variant | Vitest duration | Time in the tag, summed over workers | Of which: stack | Parse | Lookup |
|---|---|---|---|---|---|
| tag does nothing | 630–675 ms | 2 ms | | | |
| read, cached on `strings` | 677–706 ms | 438 ms | 192 ms | 211 ms | 16 ms |
| read, no cache | 705–729 ms | 477 ms | 208 ms | 233 ms | 17 ms |
| native module runner, cached | 1.06 s (runner) | 286 ms | 49 ms | 183 ms | |

That is about 73 µs per call site under Vite: 32 µs for one Vite-mapped frame, 5 ms per file for
reading, parsing and walking it, and 3 µs for the lookup. The wall clock grows by 30–60 ms, which
is 5–8%. The `strings` cache saves only repeated calls, here the 720 `test.for` calls. With the
default isolation each test file re-imports Core, so the caches last one file.

## Spike 4: the row of a `test.for` case

`test-for-row/` prototypes the adapter's side. Vitest 5.1.2 keeps the row only in a closure:
`cases.forEach((item, idx) => test(title, options, (ctx) => handler(item, ctx)))`. Nothing on the
task, its context or its `meta` holds it, and a custom runner's hooks see tasks, not rows.

```bash
pnpm exec vitest run --config spike/test-for-row/vitest.config.ts
SPIKE_NO_SOURCE=1 pnpm exec vitest run --config spike/test-for-row/vitest.config.ts
```

**The chosen route: `test.for(cases(rows))(title, scenario(), body)`.** `cases(…)` returns its
rows unchanged and hands them to the next `scenario(…)` call, which JavaScript evaluates after it.
`scenario(…)` puts a scenario ID, a string, in the documented `meta` option. Every case of one
`test.for` carries that ID, and a case's position among the siblings carrying it is its row index,
since Vitest registers the cases in row order. Every variant tried resolves its row: `test.for`,
`it.for`, `test.each`, rows from a variable, equal rows, a single row, a spread
`{ ...scenario(), timeout }`, `skip`, `concurrent`, `test.extend(…).for` and nested
`describe` blocks. Each case's row reaches the reporter through `task.meta`.

**Misuse fails loudly.**

| Misuse | With source reading | Without it |
|---|---|---|
| `test.for(rows)` without `cases(…)` | collection error at the `scenario(…)` line | each case fails: several cases share a scenario but have no rows |
| the same with a single row | collection error at the `scenario(…)` line | **not caught**: reports as a plain scenario |
| `cases(…)` away from its `test.for`, a plain scenario next | collection error at the `cases(…)` line | the cases fail on the row count |
| `cases(…)` that no `scenario(…)` takes | file error at the `cases(…)` line, from the setup file's `beforeAll` | the same, without the line |

With source reading, `scenario(…)` reads its own call site, takes the enclosing call, and checks
that a `test.for(…)` or `test.each(…)` there has a `cases(…)` call as its argument, the one
whose rows are pending.

**Rejected: wrapping `test.for`, `test.each` and `extend` from the setup file** (commit
`ac598ed`). It gives the rows with test files untouched, but relies on Vitest internals: the
non-enumerable `test.fn`, and chains that copy its properties when they are created.
