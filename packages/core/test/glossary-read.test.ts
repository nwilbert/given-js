import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { resolveName } from '../src/glossary/names.ts';
import { readGlossary, readWorkerGlossary } from '../src/glossary/read.ts';
import type { GlossaryTerm } from '../src/schema.ts';

function fixture(name: string): string {
  return fileURLToPath(new URL(`fixtures/glossary/${name}/`, import.meta.url));
}

function expected(name: string): GlossaryTerm[] {
  return JSON.parse(readFileSync(`${fixture(name)}expected.json`, 'utf8')) as GlossaryTerm[];
}

/** A root in the temp directory whose GLOSSARY.md holds `lines`. */
function glossaryFile(...lines: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'given-glossary-'));
  writeFileSync(join(root, 'GLOSSARY.md'), [...lines, ''].join('\n'));
  return root;
}

describe('readGlossary', () => {
  test('reads a table glossary as pytest-given does', () => {
    const root = fixture('table');
    const glossary = readGlossary(
      { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
      root,
    );
    expect(glossary.terms).toEqual(expected('table'));
  });

  test('A Markdown glossary reads each term paragraph as a term of its section', scenario(), () => {
    Given`a ${Gj['Markdown glossary']} of ${Gj['Term paragraph'].l.s} under the headings Lending, Penalties and Q&A`;
    const root = fixture('paragraph');
    When`it is read`;
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'paragraph' }, root);
    Then`each ${Gj['Term paragraph'].l} is a ${Gj.Term.l}, in the ${Gj['Glossary section'].l} of its heading`;
    expect(glossary.terms.map((t) => [t.canonical, t.section])).toEqual([
      ['Member', 'Lending'],
      ['Item', 'Lending'],
      ['Loan', 'Lending'],
      ['lend', 'Lending'],
      ['Due Date', 'Lending'],
      ['Fine', 'Penalties'],
      ['Renewal', 'Q&A'],
    ]);
    Then`each keeps its definition, its ${Gj['Definition ref'].l.s} and its ${Gj['Avoided word'].l.s}`;
    expect(glossary.terms).toEqual(expected('paragraph'));
  });

  test('without a kind column, kinds stay null until stories infer them (Phase 4)', () => {
    const root = fixture('table');
    const glossary = readGlossary(
      { file: 'GLOSSARY.md', format: 'table', termColumn: 'Term', definitionColumn: 'Meaning' },
      root,
    );
    expect(glossary.terms.map((t) => t.kind)).toEqual([null, null, null, null, null, null]);
  });

  test('a missing file fails the run', () => {
    expect(() => readGlossary({ file: 'MISSING.md', format: 'table' }, fixture('table'))).toThrow(
      'glossary file not found:',
    );
  });

  test('a file without a table fails the run', () => {
    expect(() => readGlossary({ file: 'GLOSSARY.md', format: 'table' }, fixture('prose'))).toThrow(
      'found no Markdown pipe table in the glossary file',
    );
  });

  test('a definition’s bold span naming no term stays literal', () => {
    const root = glossaryFile(
      '| Term | Definition |',
      '|---|---|',
      '| Guest | Books a **Room** with a **voucher**. |',
      '| Room | A bookable room. |',
    );
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'table' }, root);
    expect(glossary.terms[0]?.definition?.parts).toEqual([
      { value: 'Books a ' },
      { term_id: 'room', display: 'Room' },
      { value: ' with a **voucher**.' },
    ]);
  });

  test('a bold span holding code stays literal', () => {
    const root = glossaryFile(
      '| Term | Definition |',
      '|---|---|',
      '| Guest | Books a **the `Room`**. |',
      '| Room | A bookable room. |',
    );
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'table' }, root);
    expect(glossary.terms[0]?.definition?.parts).toEqual([{ value: 'Books a **the `Room`**.' }]);
  });

  test('two rows whose terms derive one ID fail the run', () => {
    const root = glossaryFile(
      '| Term | Definition |',
      '|---|---|',
      '| Guest | A person. |',
      '| guest | Another person. |',
    );
    expect(() => readGlossary({ file: 'GLOSSARY.md', format: 'table' }, root)).toThrow(
      `${join(root, 'GLOSSARY.md')}:4: term 'guest' (id 'guest') conflicts with an earlier row.`,
    );
  });

  test('a kind column reads each kind by any of its names, and refuses another', () => {
    const table = ['| Term | Definition | Kind |', '|---|---|---|'];
    const options = { file: 'GLOSSARY.md', format: 'table', kindColumn: 'Kind' } as const;
    const root = glossaryFile(
      ...table,
      '| Guest | A person. | Actor |',
      '| Room | A room. | work object |',
      '| book | Reserve. | activity |',
    );
    expect(readGlossary(options, root).terms.map((t) => t.kind)).toEqual([
      'actor',
      'object',
      'activity',
    ]);
    expect(() =>
      readGlossary(options, glossaryFile(...table, '| Guest | A person. | person |')),
    ).toThrow("unrecognized kind 'person'");
    expect(() =>
      readGlossary(options, glossaryFile(...table, '| Guest | A person. | constructor |')),
    ).toThrow("unrecognized kind 'constructor'");
  });

  test('a table in a block quote or a list reads its cells past the quote and list markers', () => {
    const root = glossaryFile(
      '> | Term | Definition |',
      '> |---|---|',
      '> | Guest | A person staying. |',
      '',
      '- > | Term | Definition |',
      '  > |---|---|',
      '  > | Room | A place to sleep. |',
    );
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'table' }, root);
    expect(glossary.terms.map((t) => [t.canonical, t.definition?.text])).toEqual([
      ['Guest', 'A person staying.'],
      ['Room', 'A place to sleep.'],
    ]);
  });

  test('a setext heading over several lines names its section in one line', () => {
    const root = glossaryFile(
      'Rooms and',
      '  their guests',
      '---',
      '',
      '| Term | Definition |',
      '|---|---|',
      '| Guest | A person staying. |',
    );
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'table' }, root);
    expect(glossary.terms[0]?.section).toBe('Rooms and their guests');
  });

  test('a table whose header names none of the named columns is skipped', () => {
    const root = glossaryFile(
      '| Price | Amount |',
      '|---|---|',
      '| Coffee | 2 |',
      '',
      '| Term | Definition |',
      '|---|---|',
      '| Guest | A person. |',
    );
    const glossary = readGlossary(
      { file: 'GLOSSARY.md', format: 'table', termColumn: 'Term', definitionColumn: 'Definition' },
      root,
    );
    expect(glossary.terms.map((t) => t.canonical)).toEqual(['Guest']);
  });

  test('a column index or name the table lacks fails the run', () => {
    const root = glossaryFile('| Term | Definition |', '|---|---|', '| Guest | A person. |');
    expect(() =>
      readGlossary({ file: 'GLOSSARY.md', format: 'table', definitionColumn: 2 }, root),
    ).toThrow('column index 2 is out of range for a table with 2 column(s)');
    expect(() =>
      readGlossary({ file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' }, root),
    ).toThrow("column 'Avoid' not found in table header");
  });

  test('a paragraph file without a term line fails the run', () => {
    expect(() =>
      readGlossary({ file: 'GLOSSARY.md', format: 'paragraph' }, glossaryFile('Just prose.')),
    ).toThrow('found no `**Term**:` line in the glossary file');
  });

  test('a paragraph file skips the subsections of a skipped section', () => {
    const root = glossaryFile(
      '**Guest**: A person.',
      '',
      '## Relationships',
      '',
      '### Bookings',
      '',
      '**Room**: Not a term here.',
    );
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'paragraph' }, root);
    expect(glossary.terms.map((t) => t.canonical)).toEqual(['Guest']);
  });

  test('a backslash-only line adds a break, as pytest-given reads it', () => {
    const root = glossaryFile('**Order**: One\\', '\\', 'two');
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'paragraph' }, root);
    expect(glossary.terms[0]?.definition?.text).toBe('One<br><br>two');
  });
});

describe('readWorkerGlossary', () => {
  test('keeps a refusal for the steps that name a term', () => {
    expect(readWorkerGlossary({ file: 'MISSING.md', format: 'table' }, fixture('table'))).toEqual({
      file: 'MISSING.md',
      unreadable: expect.stringContaining('glossary file not found') as string,
    });
  });

  test('throws a fault that is no refusal', () => {
    const options = { file: undefined as unknown as string, format: 'table' } as const;
    expect(() => readWorkerGlossary(options, fixture('table'))).toThrow(TypeError);
  });
});

describe('resolveName', () => {
  const glossary = readGlossary(
    { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
    fixture('table'),
  );

  test('finds a term by its name, in any case, or its S-form', () => {
    expect(resolveName(glossary, 'Guest')?.id).toBe('guest');
    expect(resolveName(glossary, 'rooms')?.id).toBe('room');
    expect(resolveName(glossary, 'cancellation policy')?.id).toBe('cancellation-policy');
    expect(resolveName(glossary, 'Customer')).toBeNull();
  });
});

describe('avoided words', () => {
  test("naming another term, or its S-form, fail the run, as pytest-given's file glossaries do", () => {
    const root = glossaryFile(
      '| Term | Definition | Avoid |',
      '|---|---|---|',
      '| Guest | A person booking. | Customers (in old APIs) |',
      '| Customer | A paying account. | |',
    );
    expect(() =>
      readGlossary({ file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' }, root),
    ).toThrow(
      `${join(root, 'GLOSSARY.md')}:3: avoided word 'Customers' of term 'Guest' names term 'Customer'.`,
    );
  });

  test('An avoid entry that is only a note fails the run', scenario(), () => {
    Given`a ${Gj['Markdown glossary']} whose ${Gj.Term.l} Guest avoids "Client, (legacy screens only)"`;
    const root = glossaryFile(
      '| Term | Definition | Avoid |',
      '|---|---|---|',
      '| Guest | A person booking. | Client, (legacy screens only) |',
    );
    When`the ${Gj.Glossary.l} is read`
      .Then`the run fails, naming the entry and its line, which holds no ${Gj['Avoided word'].l}`;
    expect(() =>
      readGlossary({ file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' }, root),
    ).toThrow(
      `${join(root, 'GLOSSARY.md')}:3: avoid entry '(legacy screens only)' has no avoided word.`,
    );
  });

  test('naming no term are kept', () => {
    const root = glossaryFile(
      '| Term | Definition | Avoid |',
      '|---|---|---|',
      '| Guest | A person. | Client |',
    );
    const glossary = readGlossary(
      { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
      root,
    );
    expect(glossary.terms[0]?.avoid).toEqual(['Client']);
  });
});
