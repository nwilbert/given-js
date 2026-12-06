---
title: Attachments
---

# Attachments

`attach(label, content)`

Attach data to the open step. A string is stored as text, anything else as JSON.

```ts
attach('Receipt', 'Coffee x1     €2.00'); // text
attach('Machine state', { coffees: 9, price: 2 }); // JSON
```

An attachment belongs to the open step, so call `attach` after a `Given`, `When` or `Then` line.
Calling it before the first step throws, and so does calling it in teardown.

The label must be a string; a template literal is fine. Images are not supported yet.

In a [parameter table](./parameter-tables.md), the label must be the same in every case. If the
content differs between cases, it becomes a column, named after the label, and the step shows a
badge that points to it.

Attach content that is the same on every run. A timestamp or a generated ID shows the scenario as
changed in every [delta report](https://nwilbert.github.io/pytest-given/latest/delta-report/):
use `vi.useFakeTimers()` or a fixed clock, and a seeded ID generator.
