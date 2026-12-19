import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { GivenError } from '../src/errors.ts';
import type { RawFinding } from '../src/lint/catalog.ts';
import { applyConfig, checkLint, lintConfig, lintEnabled } from '../src/lint/config.ts';

function finding(overrides: Partial<RawFinding> = {}): RawFinding {
  return {
    rule: 'missing-phase',
    subject: 'test/a.test.ts > buys a coffee',
    location: { relpath: 'test/a.test.ts', line: 3 },
    message: 'missing: When',
    ...overrides,
  };
}

describe('severities', () => {
  test("a rule's severity overrides its default", scenario(), () => {
    Given`a ${Gj['Lint rule'].l} set to warn where its default ${Gj.Severity.l} is off`;
    const option = { rules: { 'dead-term': 'warn' } } as const;
    When`the lint option is read`;
    const config = lintConfig(option);
    Then`the rule fires at warn, and the other rules keep their defaults`;
    expect(config.severities['dead-term']).toBe('warn');
    expect(config.severities['missing-phase']).toBe('warn');
  });

  test('a finding of a rule set off is dropped', () => {
    const config = lintConfig({ rules: { 'missing-phase': 'off' } });
    expect(applyConfig([finding()], config)).toEqual([]);
  });

  test('a finding takes its rule severity', () => {
    const config = lintConfig({ rules: { 'missing-phase': 'error' } });
    expect(applyConfig([finding()], config)).toEqual([{ ...finding(), severity: 'error' }]);
  });
});

describe('ignore entries', () => {
  test('an ignore entry that suppresses nothing is a stale-ignore error', scenario(), () => {
    Given`an ignore entry for ${Gj['Lint finding'].l.s} of the dead-term rule`;
    const config = lintConfig({ ignore: ['dead-term: legacy-*'] });
    When`the ${Gj['Narration lint'].l} finds nothing`;
    const findings = applyConfig([], config);
    Then`the entry is itself an error ${Gj['Lint finding'].l}`;
    expect(findings).toEqual([
      {
        rule: 'stale-ignore',
        severity: 'error',
        subject: 'dead-term: legacy-*',
        location: null,
        message: 'suppressed no finding',
      },
    ]);
  });

  test('a bare entry suppresses any rule, a scoped one only its own', () => {
    const tag = finding({ rule: 'tag-shadows-term', subject: 'glossary', location: null });
    const config = lintConfig({
      ignore: ['test/a.test.ts > *', 'dead-term: glossary'],
    });
    expect(applyConfig([finding(), tag], config)).toEqual([
      { ...tag, severity: 'warn' },
      {
        rule: 'stale-ignore',
        severity: 'error',
        subject: 'dead-term: glossary',
        location: null,
        message: 'suppressed no finding',
      },
    ]);
  });

  test('an entry scoped to a rule set off is stale', () => {
    const config = lintConfig({
      rules: { 'missing-phase': 'off' },
      ignore: ['missing-phase: *'],
    });
    expect(applyConfig([finding()], config).map((f) => f.rule)).toEqual(['stale-ignore']);
  });

  test('a scenario ID with a colon is a bare pattern', () => {
    const subject = 'test/a.test.ts > refunds: partial > pays back';
    for (const entry of ['test/a.test.ts > refunds: partial > *', 'kiosk: a > b']) {
      expect(lintConfig({ ignore: [entry] }).ignores).toEqual([
        { raw: entry, rule: null, pattern: entry },
      ]);
    }
    const config = lintConfig({ ignore: ['test/a.test.ts > refunds: partial > *'] });
    expect(applyConfig([finding({ subject })], config)).toEqual([]);
  });

  test('a rule prefix is trimmed off the pattern', () => {
    expect(lintConfig({ ignore: ['dead-term:  legacy-*'] }).ignores).toEqual([
      { raw: 'dead-term:  legacy-*', rule: 'dead-term', pattern: 'legacy-*' },
    ]);
  });

  test('* matches any run, ? one character, and brackets only themselves', () => {
    const subject = 'test/a.test.ts > adds [water]';
    const matches = (pattern: string) =>
      applyConfig([finding({ subject })], lintConfig({ ignore: [pattern] })).length === 0;
    expect(matches('test/*.test.ts > adds [water]')).toBe(true);
    expect(matches('test/?.test.ts > adds [water]')).toBe(true);
    expect(matches('test/a.test.ts > adds [w]')).toBe(false);
    expect(matches('test/a.test.ts > adds w')).toBe(false);
    expect(matches('test/a.test.ts > adds')).toBe(false);
    expect(matches('test/a.test.ts.+')).toBe(false);
  });
});

describe('order', () => {
  test('errors come first, then by file, line, rule and subject, and stale entries last', () => {
    const config = lintConfig({
      rules: { 'dead-term': 'error' },
      ignore: ['nothing'],
    });
    const later = finding({ location: { relpath: 'test/b.test.ts', line: 1 } });
    const lower = finding({ location: { relpath: 'test/a.test.ts', line: 9 } });
    const dead = finding({ rule: 'dead-term', subject: 'guest', location: null });
    const tagB = finding({ rule: 'tag-shadows-term', subject: 'b', location: null });
    const tagA = finding({ rule: 'tag-shadows-term', subject: 'a', location: null });
    const avoided = finding({ rule: 'avoided-word' });
    const ordered = applyConfig([later, lower, tagB, dead, finding(), tagA, avoided], config);
    expect(ordered.map((f) => [f.severity, f.rule, f.subject, f.location?.line])).toEqual([
      ['error', 'dead-term', 'guest', undefined],
      ['warn', 'tag-shadows-term', 'a', undefined],
      ['warn', 'tag-shadows-term', 'b', undefined],
      ['warn', 'avoided-word', 'test/a.test.ts > buys a coffee', 3],
      ['warn', 'missing-phase', 'test/a.test.ts > buys a coffee', 3],
      ['warn', 'missing-phase', 'test/a.test.ts > buys a coffee', 9],
      ['warn', 'missing-phase', 'test/a.test.ts > buys a coffee', 1],
      ['error', 'stale-ignore', 'nothing', undefined],
    ]);
  });
});

describe('checkLint', () => {
  test('an unknown rule fails', () => {
    expect(() => {
      checkLint({ rules: { nope: 'warn' } as never });
    }).toThrow(
      new GivenError(
        "unknown rule 'nope' in the lint option's rules (known: avoided-word, dead-term, missing-phase, tag-shadows-term, unresolved-definition-ref).",
      ),
    );
  });

  test('an unknown severity fails', () => {
    expect(() => {
      checkLint({ rules: { 'dead-term': 'loud' as never } });
    }).toThrow(
      new GivenError(
        "unknown severity 'loud' for rule 'dead-term' in the lint option's rules; expected one of off, warn, error.",
      ),
    );
  });

  test('an unknown rule prefix fails', () => {
    expect(() => {
      checkLint({ ignore: ['nope: *'] });
    }).toThrow(
      new GivenError(
        "unknown rule prefix 'nope' in the lint option's ignore entry 'nope: *' (known: avoided-word, dead-term, missing-phase, tag-shadows-term, unresolved-definition-ref).",
      ),
    );
  });

  test('no option and a valid one pass', () => {
    expect(() => {
      checkLint(undefined);
      checkLint({ enabled: true, rules: { 'dead-term': 'warn' }, ignore: ['*'] });
    }).not.toThrow();
  });
});

describe('lintEnabled', () => {
  let saved: string | undefined;
  beforeEach(() => {
    saved = process.env.GIVEN_LINT;
    Reflect.deleteProperty(process.env, 'GIVEN_LINT');
  });
  afterEach(() => {
    if (saved === undefined) Reflect.deleteProperty(process.env, 'GIVEN_LINT');
    else process.env.GIVEN_LINT = saved;
  });

  test('the option decides, off by default', () => {
    expect(lintEnabled(undefined)).toBe(false);
    expect(lintEnabled({})).toBe(false);
    expect(lintEnabled({ enabled: true })).toBe(true);
  });

  test('GIVEN_LINT sets it for one run over the option', () => {
    process.env.GIVEN_LINT = 'true';
    expect(lintEnabled({ enabled: false })).toBe(true);
    process.env.GIVEN_LINT = 'false';
    expect(lintEnabled({ enabled: true })).toBe(false);
  });

  test('any other GIVEN_LINT fails', () => {
    process.env.GIVEN_LINT = 'yes';
    expect(() => lintEnabled(undefined)).toThrow(
      new GivenError("GIVEN_LINT must be 'true' or 'false', not 'yes'."),
    );
  });
});
