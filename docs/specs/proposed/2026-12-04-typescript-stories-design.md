# TypeScript Stories — Design Spec

## Goal

Bring pytest-given's stories, pins and kind inference to the
[TypeScript integration](../2026-11-22-typescript-integration-design.md). They were its fourth phase
and moved here so the integration can land without them: a report without stories is complete,
and pytest-given renders it with an empty Stories tab. Until this lands, the report's `stories` is
`[]`, every scenario's `story_ids` is `[]`, every `pins` is `null`, and a glossary term declared
without a kind stays without one.

## Authoring

pytest-given's forms, as the integration's design first wrote them:

| pytest-given | TypeScript |
|---|---|
| `story(title, [sentence(…)])` | `story(title, { name: sentence(…), … })` |
| `pins=[story['name']]` on `@scenario` | `scenario({ pins: [checkout.place] })` |
| `stories=` on `@scenario` | `scenario({ stories: [checkout] })` |
| `pins=` on a step | ``When`I place an order`.pin(checkout.place);`` |

**Stories** are objects whose keys name their sentences:

```ts
export const checkout = story('Checking out', {
  place: sentence(terms.Guest, terms.places, 'an', terms.Order),
  brew: sentence(
    clause(terms.Barista, terms.brews, terms.Coffee),
    clause(terms.Barista, terms.serves, terms.Guest),
  ),
});
```

`checkout.place` is a pin, so a pin naming no sentence is a type error. A story with unnamed
sentences takes an array, and `checkout.sentences[2]` pins by position.

**Scenario options** gain `stories` (`Story[]`) and `pins` (`Pin[]`, `[]` stating the scenario's
own pins as empty), with pytest-given's three levels of binding: `stories`, the scenario's `pins`,
a step's pins ([Pins](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-09-21-pins-design.md#binding-and-coverage)).

**Pins go on the step's line**, so removing Given.js still deletes the line. `.pin()` with no
argument is pytest-given's `pins=[]`: exactly no pins, and no narration matching.

**Stories are found** through the `stories` and `pins` of the suite's scenarios and steps, and
through an adapter option for stories no scenario names yet, which the reporter imports in the main
process through `vitest.import`, as it imports a code glossary.

**Kind inference** runs over the stories' clauses as pytest-given's does: position 0 is an actor,
odd positions activities, even positions from 2 on actors or work objects. A term declared without
a kind takes the kind its positions give, and a declared kind its positions contradict fails the
run.

## Found while reading pytest-given

Open points a plan settles, each with the lead the first reading found:

- **Integer-like keys.** JavaScript orders an object's integer-like keys (`'2'`) before its other
  keys, so `{ b: …, '2': … }` would number its sentences against the source. Refuse them.
- **Reserved keys.** A story exposes `sentences`, so no sentence can be named that. Anything else
  the story exposes is reserved the same way, which argues for keeping its data under a symbol.
- **Position.** pytest-given numbers sentences from 1 and `story[3]` is sentence 3. A JavaScript
  array counts from 0, so `checkout.sentences[2]` is sentence 3. The report's `sentence_id` is the
  1-based number either way.
- **Mixed names.** pytest-given lets one story mix named and unnamed sentences, and its hotel
  booking example does. The object and array forms cannot, so a port names every sentence or the
  design adds a form for an unnamed sentence among named ones.
- **One story, many copies.** A story module runs once per test file in each worker. The reporter
  merges stories by ID, keeps identical copies as one, and refuses two stories with one ID declared
  at different places. Scenario metadata travels from worker to reporter as plain data, so a story
  in it is its data, not the object.
- **Pins on chains and helpers.** ``When`…`.Then`…`.pin(p)`` pins the `then`. Whether
  `When.helper` takes pins is open.
- **Grouping.** A step whose pins differ between the cases of a grouped `test.for` scenario fails
  the run, as pytest-given's grouping refuses varying `pins=`, `[]` and none counting as different.
- **Where kinds are checked.** pytest-given checks a declared kind when `clause(…)` runs. A
  TypeScript term handle carries no kind, so the checks run in the reporter against the glossary,
  naming the story and sentence, unless handles start carrying their kind.
- **Order.** pytest-given lists stories in declaration order. Across workers that order is the
  stories' source locations.
