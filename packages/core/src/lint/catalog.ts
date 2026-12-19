// The narration lint's vocabulary: its rules, their default severities and its findings, with
// pytest-given's names and defaults (lint/catalog.py).
import type { SourceLocation, Step } from '../schema.ts';

export type Severity = 'off' | 'warn' | 'error';

/** Where each step of a report was written, which the report itself never carries. */
export type StepSources = ReadonlyMap<Step, SourceLocation>;

export const RULES = [
  'missing-phase',
  'tag-shadows-term',
  'avoided-word',
  'unresolved-definition-ref',
  'dead-term',
] as const;

export type RuleId = (typeof RULES)[number];

export const SEVERITIES: readonly Severity[] = ['off', 'warn', 'error'];

export const DEFAULTS: Readonly<Record<RuleId, Severity>> = {
  'missing-phase': 'warn',
  'tag-shadows-term': 'warn',
  'avoided-word': 'warn',
  'unresolved-definition-ref': 'warn',
  'dead-term': 'off',
};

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
