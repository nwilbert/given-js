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
| `experimental.viteModuleRunner: false` | **44/44** | 0/44, `?vitest=` in the URL | **44/44** | 44/44 |

- **Under Vite's module runner**, Vitest evaluates each module with `vm.runInThisContext` and maps
  frames in Vite's own `Error.prepareStackTrace` interceptor. Node never registers those maps, even
  with `module.setSourceMapsSupport(true)` before the test files load. A structured frame carries
  the transformed position. Even a `.js` file is off by two lines, from Vite's import rewriting.
  The only public route to the original position is the `stack` text, which Vite's interceptor
  writes. Vitest reads its own task locations the same way (`findTestFileStackTrace`).
- **Under the native module runner**, Node strips types in place, so the raw frame is already the
  original position, and the stack text agrees with it.
- **One reader serves both.** It captures one frame (`Error.stackTraceLimit = 1`) with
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
task, its context or its `meta` holds it.

- **The case index is free.** Every case of one `test.for` gets the same options object, and
  Vitest copies `options.meta`'s values into each task's own `meta` by reference. An object that
  `scenario(…)` puts in `meta` is therefore shared by exactly the cases of one `test.for`, and a
  case's position among its siblings that share it is its row index. This holds for `test.for`,
  `test.each`, `it.for`, chained modifiers, `test.extend(…).for` and a spread
  `{ ...scenario(), timeout }`.
- **A getter on `meta` cannot number the cases.** Vitest reads `meta` twice per case
  (`assignDefined` reads each key twice).
- **Route B: wrap `for`, `each` and `extend` from the setup file.** The setup file runs before the
  test file in the same worker and sees the same `test` object. Wrapping `test.for` and
  `test.each`, the same pair on `test.fn` (from which `test.skip`, `test.only` and the other chains
  copy theirs), and `extend` so that extended tests are wrapped too, gives the rows to every
  variant tried. Each case's row reaches the reporter through `task.meta` and `testCase.meta()`.
  The test files stay untouched. The cost is reliance on Vitest internals: the non-enumerable
  `test.fn`, and chains that copy its properties when they are created.
- **Route C: a `cases(rows)` marker**, as in ``test.for(cases([…]))``, which hands its rows to the
  next `scenario(…)` call. It works on every variant and needs no Vitest internals. It is a wrapper
  to unwrap, like `named(…)`, and a `cases(…)` called away from its `test.for` would hand its rows
  to the wrong scenario.
- `test.concurrent.for` resolves the right row into each case's `meta`. A worker-global "current
  case" is clobbered there, which is the documented non-goal.
