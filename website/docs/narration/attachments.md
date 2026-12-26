---
title: Attachments
---

# Attachments

`attach(label, content, { contentType })`

Attach data to the open step: text, an [image](#images), or any value that can be shown as JSON.

```ts
attach('Receipt', 'Coffee x1     €2.00'); // text
attach('Machine state', { coffees: 9, price: 2 }); // JSON
attach('Kiosk', await page.screenshot()); // image
```

An attachment belongs to the open step, so call `attach` after a `Given`, `When` or `Then` line.
Calling it before the first step throws, and so does calling it in teardown.

A string is stored as text, a `Uint8Array`, a `Buffer` or an `ArrayBuffer` as the image it holds, and
anything else as JSON. The label must be a string; a template literal is fine.

In a [parameter table](./parameter-tables.md), the label must be the same in every case. If the
content differs between cases, it becomes a column, named after the label, and the step shows a
badge that points to it.

Attach content that is the same on every run. A timestamp or a generated ID shows the scenario as
changed in every [delta report](https://nwilbert.github.io/pytest-given/latest/delta-report/):
use `vi.useFakeTimers()` or a fixed clock, and a seeded ID generator.

## Images

Attach the bytes of a PNG, JPEG, GIF or WebP image. Given.js recognizes the format from the bytes, so
you don't name it. SVG is the exception: say that a string or bytes hold one.

```ts
attach('Kiosk', await page.screenshot()); // from Playwright
attach('Floor plan', readFileSync('plan.png')); // from a file
attach('Chart', svgText, { contentType: 'image/svg+xml' }); // an SVG
```

`attach` takes no path: a string is always text. It returns nothing to await, so `await` a promise
yourself, and pass `await blob.arrayBuffer()` for a `Blob`. Bytes that are no image, an empty SVG,
a promise and a `Blob` throw, whether or not the run writes a report.

In the HTML report, click an attachment's badge to see the image, and the image to enlarge it. The
Markdown report links to the file.

### Where images are stored

The report names each image, and the file lies in a folder beside it: `report.json` has
`report.json.attachments/`, and the HTML and Markdown rendered from it have folders of their own.
**When you copy, publish or upload a report, take its folder along.** For an HTML report that travels
as one file, render it with
`npx given report reports/given/report.json --embed-attachments -o report.html`.

Each run deletes the images its report no longer uses from the folder, and leaves any other file
alone.

If you commit a report, add this line to `.gitattributes`:

```gitattributes
**/*.attachments/** -text
```

Without it, Git may change the line endings of an SVG. The image then no longer matches the hash the
report holds, and pytest-given refuses it.

### Screenshots in a delta report

A delta report compares images byte for byte, so a clock, an animation or another platform's fonts
show the scenario as changed. Freeze the time
([`page.clock`](https://playwright.dev/docs/clock) in Playwright), turn animations off
(`#!ts page.screenshot({ animations: 'disabled' })`), and compare reports from one platform.
