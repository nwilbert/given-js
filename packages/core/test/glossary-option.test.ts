import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { glossary as declare } from '../src/glossary/code.ts';
import {
  checkGlossary,
  type GlossaryOption,
  isCodeGlossary,
  loadGlossary,
  resolvedGlossary,
} from '../src/glossary/option.ts';
import { GivenError } from '../src/errors.ts';

const root = mkdtempSync(join(tmpdir(), 'given-option-'));
const file = join(root, 'GLOSSARY.md');
writeFileSync(file, '| Term | Definition |\n|---|---|\n| Guest | Someone staying. |\n');

const markdown: GlossaryOption = { file, format: 'table' };
const code: GlossaryOption = { module: join(root, 'language.ts') };
const noModule = () => Promise.reject(new Error('no module is imported'));

describe('the glossary option', () => {
  test('names a Markdown file or a module, not both', () => {
    expect(() => {
      checkGlossary({ ...markdown, ...code });
    }).toThrow('not both');
    expect(() => {
      checkGlossary(markdown);
      checkGlossary(code);
      checkGlossary(undefined);
    }).not.toThrow();
  });

  test('is a code glossary by its module, one left undefined being none', () => {
    expect(isCodeGlossary(code)).toBe(true);
    expect(isCodeGlossary(markdown)).toBe(false);
    expect(isCodeGlossary({ ...markdown, module: undefined })).toBe(false);
  });

  test('resolves its paths against a root', () => {
    expect(resolvedGlossary(undefined, root)).toBeUndefined();
    expect(resolvedGlossary({ module: 'language.ts' }, root)).toEqual({
      module: resolve(root, 'language.ts'),
    });
    expect(resolvedGlossary({ file: 'GLOSSARY.md', format: 'table' }, root)).toEqual(markdown);
  });
});

describe('loadGlossary', () => {
  test('without an option there is no glossary', async () => {
    expect(await loadGlossary(undefined, root, noModule)).toBeNull();
  });

  test('reads the Markdown file', async () => {
    const loaded = await loadGlossary(markdown, root, noModule);
    expect(loaded?.terms.map((t) => t.canonical)).toEqual(['Guest']);
  });

  test('takes the glossary the run already read, or its refusal', async () => {
    const read = { file, glossary: { terms: [] } };
    expect(await loadGlossary(markdown, root, noModule, read)).toBe(read.glossary);
    await expect(
      loadGlossary(markdown, root, noModule, { file, unreadable: 'no table in it' }),
    ).rejects.toThrow('no table in it');
  });

  test('imports a module and takes the glossary it declares', async () => {
    const pg = declare();
    pg.term('Guest');
    const loaded = await loadGlossary(code, root, (path) => {
      expect(path).toBe(resolve(root, 'language.ts'));
      return Promise.resolve({ pg });
    });
    expect(loaded?.terms.map((t) => t.canonical)).toEqual(['Guest']);
  });

  test('names a module that does not load', async () => {
    const broken = () => Promise.reject(new Error('broken language'));
    await expect(loadGlossary(code, root, broken)).rejects.toThrow(
      'cannot load the glossary module language.ts: broken language',
    );
  });

  test("leaves a declaration's own refusal as it is", async () => {
    const refused = () => Promise.reject(new GivenError('term conflicts'));
    await expect(loadGlossary(code, root, refused)).rejects.toThrow(/^term conflicts$/);
  });
});
