# TypeScript Integration: Image Attachments — Design Spec

## Goal

`attach` takes an image, so a step shows the screenshot it was about. It works in every adapter,
since `attach` is Core's, and matters most under
[Playwright Test](../2026-11-27-typescript-playwright-design.md).

This waits for pytest-given's
[image attachments spec](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/proposed/2026-11-27-image-attachments-design.md),
which defines the schema's `FileAttachment` and how the reports show one. pytest-given 0.7.0
released report schema v1 without it, so by that spec images bump the schema's version. A reader
refuses a report of another version, so Given.js moves to the new version with the pytest-given
release that reads it.

No adapter waits for this spec. Until it lands, `attach` refuses a `Uint8Array` or a `Buffer`.

## Non-goals

- Videos, traces and other files, by pytest-given's
  [non-goal](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/proposed/2026-11-27-image-attachments-design.md#non-goals).
- Taking screenshots. The test takes them, and Given.js attaches what it is given.

## Authoring

`attach` takes a `Uint8Array` or a `Buffer` as an image, by the rules of pytest-given's
[Writing](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/proposed/2026-11-27-image-attachments-design.md#writing):

```ts
Then`the cart shows two coffees`;
attach('Cart', await page.screenshot());
```

## Writing

The files go beside the report, in any layout, since a reader only follows `path`. A worker hands
its reporter JSON, so it writes each image to a staging directory and records a reference. Under
Playwright a blob report carries only a result's attachments to the machine that merges the
shards, so there the image travels as an attachment under a reserved name starting with `_`.

## Testing

Core's tests cover the image types and the refusals. The Playwright example attaches a
screenshot of its static page, and runs sharded and not.

## Open questions

- **Screenshot bytes differ between machines.** A golden report compares a screenshot's
  `sha256`, and fonts and antialiasing change it. The example could attach a fixed image instead,
  or the golden comparison could replace the hash, as it does times and versions.

## Left to the builder

- Where the staging directory lives, and when it is removed.
