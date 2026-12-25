# TypeScript Integration: Image Attachments — Design Spec

## Goal

`attach` takes an image, so a step shows the screenshot it was about. It works in every adapter,
since `attach` is Core's, and matters most under
[Playwright Test](../2026-11-27-typescript-playwright-design.md).

This waits for pytest-given's
[image attachments spec](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/proposed/2026-11-27-image-attachments-design.md),
which defines the schema's `FileAttachment` and how the reports show one. Images join report schema
v1 as an addition, so `schema_version` stays 1. A pytest-given from before them refuses a report that
holds an image, and reads any other. So this lands once a pytest-given release reads images, and
takes its schema and moves the pin in `packages/core/pytest-given/` to it in the same commit.

No adapter waits for this spec. Until it lands, `attach` refuses a `Uint8Array` or a `Buffer`.

## Non-goals

- Videos, traces and other files, by pytest-given's
  [non-goal](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/proposed/2026-11-27-image-attachments-design.md#non-goals).
- Taking screenshots. The test takes them, and Given.js attaches what it is given.
- Reading a file. pytest-given's `attach` takes a `pathlib.Path`, which has no counterpart here: a
  string is always text, and a test passes `readFileSync(path)`.
- An option that embeds the images in the HTML that `formats` renders. `npx given report` passes
  pytest-given's `--embed-attachments` through, for a page that has to travel as one file.

## Authoring

`attach` takes a `Uint8Array` or a `Buffer` as an image, by the rules of pytest-given's
[Writing](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/proposed/2026-11-27-image-attachments-design.md#writing):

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
contradicts. A run that writes no report checks each image all the same.

## Grouping

As in pytest-given, an image that varies by case becomes an `attachment` column, its cells
`FileAttachment`s and its badge an `AttachmentRef` with the image's type. Two images are the same when
their type and `sha256` are.

## Writing

The files go where pytest-given puts them, `report.json.attachments/<sha256>.<extension>` beside
`report.json`, though a reader only follows `path`. Core copies in the missing images, writes the
report, and then removes the images it no longer names, so an interrupted run leaves extra files and
never a report without its images. It removes only files named `<sha256>.<known extension>`, and the
folder once it is empty. The HTML and Markdown get folders of their own from pytest-given.

pytest-given [refuses](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/proposed/2026-11-27-image-attachments-design.md#reading)
a file that doesn't match its `sha256`, and warns about a missing one.

**From worker to reporter.** A worker hands its reporter JSON, which names each image by its hash. The
bytes travel by the runner:

- **Vitest** stages them in a directory that the main process creates in the system's temp folder,
  hands to the workers and removes when the run ends. A run that writes no report stages nothing.
- **A sharded Vitest run** puts them into the test's metadata as base64 instead. A blob carries the
  metadata to the machine that merges the shards, and no staged file. That makes the blob larger, so
  only a sharded run does it.
- **Playwright** carries them as attachments under a reserved name starting with `_`, as it does the
  recording. A blob report holds a result's attachments, so sharded runs need nothing more.

## Testing

Core's tests cover the image types, the refusals, the cleanup and, on fixed bytes, the hash. Both
adapters run a suite with an image sharded and not, and compare the two reports.

The Playwright example attaches a real screenshot of its static page, since that is the line a user
wants to see. A screenshot's bytes differ between platforms. The kiosk page gave the same hash on every
run on one machine, and another on each of Linux, Windows and macOS in CI, with one browser version. So
the golden comparison replaces the `sha256`, and the `path` that holds it, in both reports. Unlike
times and versions, the committed `report.json` keeps the real ones, with its image beside it: the
schema refuses a placeholder hash, and pytest-given renders the committed report.

`.gitattributes` gets `**/*.attachments/** -text`: Git could otherwise rewrite an SVG's line endings,
and its hash would no longer match.

## Documentation

The attachments page and the authoring skill cover images, and give two pieces of advice from
pytest-given's: the `.gitattributes` line for a committed report, and that the delta compares images
byte for byte. A clock, an animation or another platform's fonts marks a scenario as changed, so
freeze time, turn animations off and compare reports from one platform. The navigating skill's
`references/report-json.md` gets the new object, and `GLOSSARY.md`'s Attachment row the image.

## Left to the builder

- How a worker learns the staging directory, or that the run is sharded.
