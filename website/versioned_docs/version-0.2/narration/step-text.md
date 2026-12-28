---
title: Step text & placeholders
---

# Step text & placeholders

A step's text is a template literal, and each substitution in it is a value the report highlights. A plain
string, as in `#!ts When('I buy a coffee')`, is shown as written.

## Substitutions

| Substitution          | Example                                                                            | How it renders                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A value               | ``#!ts When`I pay ${euros} €`;``                                                   | Highlighted. In a [parameter table](./parameter-tables.mdx), a bare name that is a row key becomes a column.                                                             |
| A Boolean phrase pair | ``#!ts Then`the coffee ${served ? 'is served' : 'is refused'}`;``                  | The phrase that applies. In a parameter table, both phrases, when the condition is a bare row key and both branches are string literals (see [below](#boolean-phrases)). |
| A formatted value     | ``#!ts Then`the total is ${fmt(total, { style: 'currency', currency: 'EUR' })}`;`` | The value formatted with `Intl` options, or with a function: `#!ts fmt(total, (t) => t.toFixed(2))`.                                                                     |
| A literal value       | ``#!ts Given`a guest named ${literal(name)}`;``                                    | The value's exact characters, quotes included, so a padded or an empty string can be seen.                                                                               |
| A term ref            | ``#!ts When`a ${terms.guest} ${terms.book.s} a ${terms.room}`;``                   | The term, linked to its definition. See [Glossary](./glossary.md#term-refs).                                                                                             |

A name in parentheses or under TypeScript's `as`, `satisfies` or `!` counts as bare: `${euros as number}` is
the value of `euros`, and a column where `euros` is a row key.

Values render with one printer: strings as they are, numbers and Booleans as `String()` writes
them, `null` and `undefined` by name, a `Date` as its ISO string, anything else through Node's
`util.inspect`. `fmt`'s `Intl` options use the locale the plugin's or the Playwright reporter's `locale`
option names, `en-US` by default.

## Formatting

Scenario titles, step text and glossary definitions can use a little Markdown: `**bold**`,
`*italic*` and `` `code` ``. Everything else shows exactly as written. The rules are pytest-given's,
which its [Step text page](https://nwilbert.github.io/pytest-given/latest/guide/step-text/#formatting)
lists in full:

- **Code takes single backticks.**
- **Underscores never format**, so `__init__` and `snake_case` show as written.
- **One level:** bold and italic can contain code, but nothing else.
- **No escapes:** a backslash shows as written. To show a marker, put it in a code span.

Markdown is read only in the text you write, never in a value or a term ref. So a span can't hold a
substitution: ``#!ts Then`**${guest}** books`;`` fails, since its markers would show as written. Keep the markers
inside the plain text beside the substitution.

## Boolean phrases

To word a Boolean in a step, write a conditional with two string literals. The true phrase comes
first:

```ts
const bookings = [{ paid: false }, { paid: true }];

test.for(bookings)('Paying confirms a booking', scenario({ rows: bookings }), ({ paid }) => {
  // …
  Then`the booking ${paid ? 'is confirmed' : 'stays pending'}`;
  expect(booking.confirmed).toBe(paid);
});
```

In the merged scenario, the step shows `the booking {is confirmed / stays pending}`, and the
parameter table keeps `true` and `false`. Hovering a row in the HTML report puts that row's phrase
into the sentence. Outside a parameter table, the step shows the phrase that applies. Any other
conditional is an ordinary value. The two phrases should complete the same sentence and word what
the column's name says.

## Scenario titles

A title is the test's own name, so the runner's output shows it as the report does. Write it as a
template literal in the `test(…)` call to name [glossary terms](./glossary.md#term-refs) through
their handles, as a step does:

```ts
test(`A ${terms.guest} can cancel until noon`, scenario(), () => {
  // …
});
```

Any other value in a title, such as a constant, is plain text. A title that isn't written in the call
itself, such as one in a variable, shows as text without term refs. A `test.for` scenario's title
also names its row keys; see [Parameter tables](./parameter-tables.mdx#scenario-titles).

typescript-eslint's type-checked configs report a handle in a template literal. Allow the two types,
beside any options you set for the rule:

```js
'@typescript-eslint/restrict-template-expressions': [
  'error',
  { allow: [{ from: 'package', package: '@given-js/core', name: ['TermHandle', 'TermRef'] }] },
],
```
