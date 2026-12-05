import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { readGlossary, resolveName } from '../src/glossary/read.ts';
import type { GlossaryTerm } from '../src/schema.ts';

function fixture(name: string): string {
  return fileURLToPath(new URL(`fixtures/glossary/${name}/`, import.meta.url));
}

function expected(name: string): GlossaryTerm[] {
  return JSON.parse(readFileSync(`${fixture(name)}expected.json`, 'utf8')) as GlossaryTerm[];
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

  test('reads a paragraph glossary as pytest-given does', () => {
    const root = fixture('paragraph');
    const glossary = readGlossary({ file: 'GLOSSARY.md', format: 'paragraph' }, root);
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
    const glossary = readGlossary(
      { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
      fixture('table'),
    );
    const policy = glossary.terms.find((t) => t.id === 'cancellation-policy');
    expect(policy?.definition?.parts.every((p) => 'value' in p || p.term_id === 'room')).toBe(true);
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
  function glossaryFile(text: string): string {
    const root = mkdtempSync(join(tmpdir(), 'given-glossary-'));
    writeFileSync(join(root, 'GLOSSARY.md'), text);
    return root;
  }

  test("naming another term, or its S-form, fail the run, as pytest-given's file glossaries do", () => {
    const root = glossaryFile(
      [
        '| Term | Definition | Avoid |',
        '|---|---|---|',
        '| Guest | A person booking. | Customers (in old APIs) |',
        '| Customer | A paying account. | |',
        '',
      ].join('\n'),
    );
    expect(() =>
      readGlossary({ file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' }, root),
    ).toThrow(
      `Given.js: ${join(root, 'GLOSSARY.md')}:3: avoided word 'Customers' of term 'Guest' names term 'Customer'.`,
    );
  });

  test('naming no term are kept', () => {
    const root = glossaryFile(
      ['| Term | Definition | Avoid |', '|---|---|---|', '| Guest | A person. | Client |', ''].join(
        '\n',
      ),
    );
    const glossary = readGlossary(
      { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
      root,
    );
    expect(glossary.terms[0]?.avoid).toEqual(['Client']);
  });
});
