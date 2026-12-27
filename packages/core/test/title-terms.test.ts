import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import type { TermReading, TitlePiece } from '../src/capture.ts';
import { term } from '../src/glossary/term.ts';
import { declaredScenario } from '../src/glossary/title-readings.ts';
import { resolvedTitle, shownTitle } from '../src/grouping/title-terms.ts';
import { captureCallSite } from '../src/source/call-site.ts';

const guest: TermReading = { name: 'Guest', display: 'guest' };
const rooms: TermReading = { name: 'Room', display: 'rooms' };

/** A title as source reading reads it, a `${…}` or `$name` in the text being a substitution. */
function pieces(title: string): TitlePiece[] {
  return title
    .split(/(\$\{[^}]*\}|\$[a-z]+)/)
    .filter(Boolean)
    .map((text): TitlePiece => {
      if (!text.startsWith('$')) return { literal: text };
      const name = text.replace(/[${}]/g, '');
      return { substitution: text, shape: { kind: 'name', text: name } };
    });
}
const termAt = (substitution: string, read: TermReading): TitlePiece => ({
  substitution,
  term: read,
});

/** Stands in for an adapter: `core.scenario()` in the arguments of a call that takes a title. */
const core = {
  scenario: (options: { rowKeys?: string[] } = {}): TitlePiece[] | null =>
    declaredScenario(captureCallSite(core.scenario), options.rowKeys)?.title ?? null,
};
const titled = (_title: string, ...titles: (TitlePiece[] | null)[]) => titles;
/** The substitutions of a title that are term refs, by how they read. */
const refs = (title: TitlePiece[] | null | undefined) =>
  title?.flatMap((piece) => ('term' in piece ? [[piece.substitution, piece.term.display]] : []));
const terms = { guest: term('Guest', 'guest'), room: term('Room', 'room') };

describe('declaredScenario', () => {
  test('a term handle is a term ref where the title names it, and no other text that reads the same is', () => {
    const who = 'guest';
    const [title] = titled(`${who} meets a ${terms.guest}`, core.scenario());
    expect(refs(title)).toEqual([['${terms.guest}', 'guest']]);
  });

  test('a handle turned into text elsewhere is none of the title’s', () => {
    const who = String(terms.guest);
    const [title] = titled(`A ${who} pays`, core.scenario());
    expect(refs(title)).toEqual([]);
  });

  test('every form of a handle is a term ref, side by side, on lines of its own or through String()', () => {
    const { guest, room } = terms;
    const many = titled.length > 0;
    const [title] = titled(
      `${guest}${room.s} ${many ? guest.s : guest} ${String(room)} ${
        guest('Alice')
        // prettier-ignore
      }`,
      core.scenario(),
    );
    expect(refs(title)?.map(([, display]) => display)).toEqual([
      'guest',
      'rooms',
      'guests',
      'room',
      'Alice',
    ]);
  });

  test("a second scenario(…) of the same test's details reads the same title", () => {
    const [one, two] = titled(`A ${terms.guest}`, core.scenario(), core.scenario());
    expect(refs(one)).toEqual([['${terms.guest}', 'guest']]);
    expect(two).toEqual(one);
  });

  test('a handle turned into text between the two calls changes nothing', () => {
    const [one, , two] = titled(
      `A ${terms.guest}`,
      core.scenario(),
      String(terms.room) === '' ? [] : null,
      core.scenario(),
    );
    expect(refs(one)).toEqual([['${terms.guest}', 'guest']]);
    expect(two).toEqual(one);
  });

  test("a loop's title names no handle of an earlier turn", () => {
    const titles = [terms.guest, null].map((who) =>
      titled(`A ${who ?? 'stranger'}`, core.scenario(), core.scenario()).map(refs),
    );
    const guest = ["${who ?? 'stranger'}", 'guest'];
    expect(titles).toEqual([
      [[guest], [guest]],
      [[], []],
    ]);
  });

  test('a substitution that names a row key stays one, whatever its value', () => {
    const { guest } = terms;
    const [title] = titled(`A ${guest}`, core.scenario({ rowKeys: ['guest'] }));
    expect(refs(title)).toEqual([]);
  });

  test('a title names the latest handles, however many a file turns into text', () => {
    for (let i = 0; i < 1000; i++) expect(String(terms.room)).toBe('room');
    const [title] = titled(`A ${terms.guest}`, core.scenario());
    expect(refs(title)).toEqual([['${terms.guest}', 'guest']]);
  });

  test('is null where the call cannot be read', () => {
    expect(declaredScenario(null)).toBeNull();
  });
});

describe('resolvedTitle', () => {
  test(
    'A term handle in a scenario title is a term ref, and a constant is text',
    scenario(),
    () => {
      Given`a ${gj.scenarioTitle} that names the ${gj.term} Guest, a constant and the ${gj.term} Room`;
      const MAX = '3';
      const [title = null] = titled(
        `A ${terms.guest} books ${MAX} ${terms.room.s}`,
        core.scenario(),
      );
      When`the ${gj.reporter} reads it beside the title the runner shows`;
      const resolved = resolvedTitle(title, ['A guest books 3 rooms'], false);
      Then`the ${gj.termHandle.s} are ${gj.termRef.s}, and the constant is text`;
      expect(resolved).toEqual([
        { literal: 'A ' },
        termAt('${terms.guest}', guest),
        { literal: ' books 3 ' },
        termAt('${terms.room.s}', rooms),
      ]);
    },
  );

  test("Vitest's placeholders stay, whatever they show", () => {
    const title = [termAt('${g}', guest), ...pieces(' stays $nights nights')];
    expect(resolvedTitle(title, ['guest stays 2 nights'], false)).toEqual(title);
  });

  test("a row's title keeps its substitutions, for grouping to read", () => {
    const title = [termAt('${g}', guest), ...pieces(' pays ${euros} of ${total}')];
    expect(resolvedTitle(title, ['guest pays 2 of 5'], true)).toEqual(title);
  });

  test('a handle that became part of a longer text is no term ref', () => {
    const title = [...pieces('Paid '), termAt('${`by ${g}`}', guest)];
    expect(resolvedTitle(title, ['Paid by guest'], false)).toEqual([{ literal: 'Paid by guest' }]);
  });

  test('a title without a ${…} is returned as it is', () => {
    const title = pieces('Paying $euros');
    expect(resolvedTitle(title, ['Paying 2'], false)).toBe(title);
    expect(resolvedTitle(null, ['Paying 2'], false)).toBeNull();
  });

  test('a title that the runner shows otherwise is none', () => {
    const title = [...pieces('100 % of '), termAt('${g}', guest)];
    expect(resolvedTitle(title, ['100 NaN guest'], false)).toBeNull();
  });
});

describe('a constant in the title of a table', () => {
  const read = (title: string, ...shown: string[]) => resolvedTitle(pieces(title), shown, false);

  test('is text beside the placeholders', () => {
    expect(read('Up to ${MAX} for $who', 'Up to 3 for Alice', 'Up to 3 for Bob Ray')).toEqual([
      { literal: 'Up to 3 for ' },
      { substitution: '$who', shape: { kind: 'name', text: 'who' } },
    ]);
  });

  test.for([
    ['${SUBJECT} $action', 'A guest pays', 'A guest leaves'],
    ['Pay ${MAX}$unit', 'Pay 30ml', 'Pay 30l'],
  ] as const)('leaves %s unread, as it could end anywhere', ([title, ...shown]) => {
    expect(read(title, ...shown)).toBeNull();
  });

  test('leaves the title unread where it holds a placeholder, and so varies', () => {
    expect(read('Tea: ${WHO_PAYS}', 'Tea: Alice pays', 'Tea: Bob pays')).toBeNull();
    const called = [termAt("${terms.guest('$who')}", { name: 'Guest', display: '$who' })];
    expect(resolvedTitle(called, ['Alice', 'Bob'], false)).toBeNull();
  });

  test('a title without one keeps its term refs, whatever its placeholders show', () => {
    const title = [termAt('${g}', guest), ...pieces(': $a $b')];
    expect(resolvedTitle(title, ['guest: x y z', 'guest: 1 2'], false)).toEqual(title);
  });
});

describe('shownTitle', () => {
  test("has the runner's text for each placeholder, and the title's term refs", () => {
    const title = [termAt('${g}', guest), ...pieces(' stays $nights nights')];
    expect(shownTitle(title, 'guest stays 2 nights')).toEqual([
      termAt('${g}', guest),
      { literal: ' stays ' },
      { literal: '2' },
      { literal: ' nights' },
    ]);
  });

  test("is the runner's whole title where nothing in it is a term, or it reads otherwise", () => {
    expect(shownTitle(pieces('Paying $euros'), 'Paying 2')).toEqual([{ literal: 'Paying 2' }]);
    expect(shownTitle([termAt('${g}', guest)], 'other')).toEqual([{ literal: 'other' }]);
  });
});
