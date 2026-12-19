// The narration lint's vocabulary: its rules, their default severities and its findings, with
// pytest-given's names and defaults (lint/catalog.py).
import type { SourceLocation } from '../schema.ts';

export type Severity = 'off' | 'warn' | 'error';

export const SEVERITIES: readonly Severity[] = ['off', 'warn', 'error'];

export const DEFAULTS = {
  'missing-phase': 'warn',
  'tag-shadows-term': 'warn',
  'avoided-word': 'warn',
  'unresolved-definition-ref': 'warn',
  'dead-term': 'off',
} as const satisfies Record<string, Severity>;

export type RuleId = keyof typeof DEFAULTS;

export const RULES: readonly RuleId[] = Object.keys(DEFAULTS) as RuleId[];

/** What a rule finds, before the configured severities and ignore entries apply. */
export interface RawFinding {
  rule: RuleId;
  subject: string;
  location: SourceLocation | null;
  message: string;
}

/** A finding as the summary prints it. `stale-ignore` is always an error and never configured. */
export interface LintFinding {
  rule: RuleId | 'stale-ignore';
  severity: 'warn' | 'error';
  subject: string;
  location: SourceLocation | null;
  message: string;
}
