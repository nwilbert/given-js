---
title: Projects & shards
---

# Projects & shards

Given.js writes one report per Vitest project, and a sharded run's report once its shards are
merged. Playwright's projects and shards work differently: see
[Playwright](../playwright.md#projects).

## Projects

A config with several Vitest projects records one project per run: `vitest --project <name>` writes
`<output>/<name>/report.json`, the name percent-encoded where a file name can't hold it. Without
`--project`, the run fails as it starts.

Only a project that installs the plugin records. Put `given()` in one project's own `plugins`, and
the others keep Vitest's own runner: `vitest` then runs them all, and writes that one project's
report.

## Shards

Sharded runs write no report of their own. `vitest --merge-reports <dir>` writes the one an
unsharded run would. With several projects it takes `--project <name>` too, so one directory of
blobs gives each project's report:

```bash
vitest run --project unit --shard=1/2 --reporter=blob --outputFile=blobs/unit-1.json
vitest run --project unit --shard=2/2 --reporter=blob --outputFile=blobs/unit-2.json
vitest run --merge-reports blobs --project unit    # writes reports/given/unit/report.json
```

A blob also carries the [images](../narration/attachments.md#images) its tests attach. Vitest writes
it as one string, which holds about 400 MB of images; beyond that, the shard fails with
`Invalid string length`. Split the run into more shards, or attach smaller images, such as JPEGs. A run
without the blob reporter has no such limit.
