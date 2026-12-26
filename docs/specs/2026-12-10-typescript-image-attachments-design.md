# TypeScript Integration: Image Attachments — Design Spec

## Goal

`attach` takes an image, so a step shows the screenshot it was about. It works in every adapter,
since `attach` is Core's, and matters most under
[Playwright Test](2026-11-27-typescript-playwright-design.md).

This follows pytest-given's
[image attachments spec](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-27-image-attachments-design.md),
which defines the schema's `FileAttachment` and how the reports show one. Images join report schema
v1 as an addition, so `schema_version` stays 1. A pytest-given from before them refuses a report that
holds an image, and reads any other. So this lands with the pytest-given release that reads images, its
schema and the pin in `packages/core/pytest-given/` in the same commit. That release also writes a
delta to `given-report/delta.json`, no longer `delta-data.json`, which the delta skill names twice.

## Non-goals

- Videos, traces and other files, by pytest-given's
  [non-goal](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-27-image-attachments-design.md#non-goals).
- Taking screenshots. The test takes them, and Given.js attaches what it is given.
- Reading a file. pytest-given's `attach` takes a `pathlib.Path`, which has no counterpart here: a
  string is always text, and a test passes `readFileSync(path)`.
- An option that embeds the images in the HTML that `formats` renders. `npx given report` passes
  pytest-given's `--embed-attachments` through, for a page that has to travel as one file.

## Authoring

`attach` takes a `Uint8Array`, a `Buffer` or an `ArrayBuffer` as an image, by the rules of
pytest-given's
[Writing](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-27-image-attachments-design.md#writing):

```ts
Then`the cart shows two coffees`;
attach('Cart', await page.screenshot());
```

The signature tells a PNG, JPEG, GIF or WebP. An SVG has none, so the test says it is one, of a string
or of bytes:

```ts
attach('Floor plan', svg, { contentType: 'image/svg+xml' });
```

Bytes of no known format raise, naming `contentType`, and so does a `contentType` the signature
contradicts. So does an empty SVG, whose attachment Playwright's blob report would lose. A run that
writes no report checks each image all the same.

A `Blob` raises too, saying to pass `await blob.arrayBuffer()`: `attach` returns nothing to await, so
it cannot read one. So does a promise, such as `page.screenshot()` without its `await`. Without these
rules, an `ArrayBuffer`, a `Blob` and a promise would all attach as the JSON `{}`.

## Grouping

As in pytest-given, an image that varies by case becomes an `attachment` column, its cells
`FileAttachment`s and its badge an `AttachmentRef` with the image's type. Two images are the same when
their type and `sha256` are.

## Writing

The files go where pytest-given puts them, `report.json.attachments/<sha256>.<extension>` beside
`report.json`, though a reader only follows `path`. Core copies in the images that are missing or
whose file doesn't match its hash, writes the report, and then removes the images it no longer names,
so an interrupted run leaves extra files and never a report without its images. Checking the hash
repairs a file that Git or an editor changed, which pytest-given would refuse after every run. Core
removes only files named `<sha256>.<known extension>`, and the folder once it is empty. The HTML and
Markdown get folders of their own from pytest-given.

pytest-given [refuses](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-27-image-attachments-design.md#reading)
a file that doesn't match its `sha256`, and warns about a missing one.

**From worker to reporter.** A worker hands its reporter JSON, which names each image by its hash. The
bytes travel by the runner:

- **Vitest** stages them in a directory that the main process creates in the system's temp folder,
  hands to the workers and removes when the run ends. A worker writes a test's images after its hooks
  and frees them, as pytest-given does. A run that writes no report stages nothing. An
  image that a worker cannot stage, since a test faked the file system for a whole block, goes into
  the test's metadata, as with the blob reporter.
- **A Vitest run with the blob reporter** puts them into the test's metadata as base64 instead, sharded
  or not. `--merge-reports` builds the report from the blobs, often on another machine, and a blob
  carries the metadata but no staged file. It does so without an `output` too, since `GIVEN_OUTPUT` may
  be set for the merge alone. That makes the blob larger, so no other run does it. The reporter looks
  in the metadata whatever the route, as `vitest.mergeReports(…)` merges blobs without the config
  saying so.
- **Playwright** stages them in such a directory too, whose path the reporter hands its workers in the
  environment, since Playwright keeps every attachment in memory until the run ends. Where a blob is
  written, with our reporter or without, or where a worker cannot stage an image, it is an attachment
  under a reserved name starting with `_`, as the recording is. A blob report holds a result's
  attachments, so sharded runs need nothing more. A run that writes neither a report nor a blob drops
  its images, as Vitest's does. The reporter looks an image
  up by its hash among those of the whole run: it copies a worker fixture's steps into every test that
  uses the fixture, but only the test that set it up hands the bytes over.

## Testing

Core's tests cover the image types, the refusals, the repair of a changed file, the cleanup and, on
fixed bytes, the hash. Both adapters run a suite with an image sharded and not, and compare the two
reports and their image files. Vitest's also merges the blob of an unsharded run, and Playwright's
suite attaches an image in a worker fixture that several tests use.

The Playwright example attaches a real screenshot of its static page, since that is the line a user
wants to see. A screenshot's bytes differ between platforms. The kiosk page gave the same hash on every
run on one machine, and another on each of Linux, Windows and macOS in CI, with one browser version. So
the golden comparison replaces the `sha256`, and the `path` that holds it, in both reports. Unlike
times and versions, the committed `report.json` keeps the real ones, with its image beside it: the
schema refuses a placeholder hash, and pytest-given renders the committed report.

- **`UPDATE_GOLDEN=1` rewrites the report and its image only when the compared reports differ, or
  the image is missing or doesn't match its hash.** Otherwise every update on another platform would
  replace the screenshot. A change to the page's look alone therefore needs the image deleted first.
- **The golden test checks the image files**, the run's and the committed ones: each `path` exists and
  matches its `sha256`. The comparison masks both, and `pnpm test:render` passes without an image, since
  pytest-given only warns about a missing one.

`.gitattributes` gets `**/*.attachments/** -text`: Git could otherwise rewrite an SVG's line endings,
and its hash would no longer match.

## Documentation

The attachments page and the authoring skill cover images, and give three pieces of advice from
pytest-given's:

- A report and its `.attachments/` folder travel together, or the HTML is rendered with
  `--embed-attachments`.
- A committed report needs the `.gitattributes` line.
- The delta compares images byte for byte. A clock, an animation or another platform's fonts marks a
  scenario as changed, so freeze time, turn animations off and compare reports from one platform.

What else changes:

- **Reading reports** and **Getting started** call the HTML report one file, which holds only without
  images or with `--embed-attachments`.
- **Coming from pytest-given** lists images as missing, and **Authoring API** says what `attach` takes.
- **The navigating skill's** `references/report-json.md` gets the new object.
- **The reviewing and delta skills** name a screenshot beside the timestamp and the generated ID, as
  content that can differ on every run.
- **The citing skill** says that a narrated citation leaves images out.
- **`GLOSSARY.md`'s** Attachment row gets the image.

## How a worker learns where images go

Vitest's reporter provides each run's route beside the glossary: the staging directory, the metadata
where the config's reporters name `blob`, or nowhere. The runner hands an attempt's images over after
its after hooks, one of which may give a test back the file system it replaced.
