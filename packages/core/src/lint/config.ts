// The lint option, as pytest-given reads its given_lint* settings (lint/config.py), and the
// findings it resolves.
import { GivenError } from '../errors.ts';
import { compare, escapedRegExp } from '../strings.ts';
import {
  DEFAULTS,
  type LintFinding,
  type RawFinding,
  type RuleId,
  RULES,
  type Severity,
  SEVERITIES,
} from './catalog.ts';

/** The narration lint, which `GIVEN_LINT` turns on or off for one run. */
export interface LintOption {
  /** Off by default. */
  enabled?: boolean;
  rules?: Partial<Record<RuleId, Severity>>;
  /** Globs over a finding's subject, each optionally scoped to one rule by a `rule-id:` prefix. */
  ignore?: string[];
}

export interface IgnoreEntry {
  raw: string;
  rule: RuleId | null;
  pattern: string;
}

export interface LintConfig {
  severities: Record<RuleId, Severity>;
  ignores: IgnoreEntry[];
}

/**
 * Fails on an unknown rule, severity or rule prefix, before any test runs. `separator` joins the
 * runner's scenario IDs, which an ignore entry may hold.
 */
export function checkLint(option: LintOption | undefined, separator: string): void {
  lintConfig(option, separator);
}

/** `GIVEN_LINT`, which sets it for one run, else the option's `enabled`. */
export function lintEnabled(option: LintOption | undefined): boolean {
  const fromEnv = process.env.GIVEN_LINT;
  if (fromEnv === undefined || fromEnv === '') return option?.enabled ?? false;
  if (fromEnv === 'true') return true;
  if (fromEnv === 'false') return false;
  throw new GivenError(`GIVEN_LINT must be 'true' or 'false', not '${fromEnv}'.`);
}

export function lintConfig(option: LintOption | undefined, separator: string): LintConfig {
  const rules = option?.rules ?? {};
  checkSeverities(rules);
  return {
    severities: { ...DEFAULTS, ...rules },
    ignores: (option?.ignore ?? []).map((raw) => ignoreEntry(raw, separator)),
  };
}

/**
 * The findings left once the severities and the ignore entries apply, errors first. A rule set
 * `off` is dropped before matching, so an entry scoped to it is stale; stale entries come last.
 */
export function applyConfig(findings: RawFinding[], config: LintConfig): LintFinding[] {
  const used = new Set<IgnoreEntry>();
  const kept: LintFinding[] = [];
  const patterns = new Map(config.ignores.map((entry) => [entry, globPattern(entry.pattern)]));
  for (const raw of findings) {
    const severity = config.severities[raw.rule];
    if (severity === 'off') continue;
    let suppressed = false;
    for (const [entry, pattern] of patterns) {
      if (entry.rule !== null && entry.rule !== raw.rule) continue;
      if (pattern.test(raw.subject)) {
        used.add(entry);
        suppressed = true;
      }
    }
    if (!suppressed) kept.push({ ...raw, severity });
  }
  kept.sort(reportOrder);
  for (const entry of config.ignores) {
    if (!used.has(entry)) {
      kept.push({
        rule: 'stale-ignore',
        severity: 'error',
        subject: entry.raw,
        location: null,
        message: 'suppressed no finding',
      });
    }
  }
  return kept;
}

const KNOWN = [...RULES].sort().join(', ');
const RULE_PREFIX = /^[a-z][a-z0-9-]*$/;

function checkSeverities(rules: Partial<Record<RuleId, Severity>>): void {
  for (const [rule, severity] of Object.entries(rules)) {
    if (!isRule(rule)) {
      throw new GivenError(`unknown rule '${rule}' in the lint option's rules (known: ${KNOWN}).`);
    }
    if (!SEVERITIES.includes(severity)) {
      throw new GivenError(
        `unknown severity '${severity}' for rule '${rule}' in the lint option's rules; expected one of ${SEVERITIES.join(', ')}.`,
      );
    }
  }
}

/**
 * A rule prefix is the text before the first colon, shaped like a rule's name. One naming no rule
 * is a typo, unless what follows holds a scenario ID's separator: then the colon is a title's.
 */
function ignoreEntry(raw: string, separator: string): IgnoreEntry {
  const colon = raw.indexOf(':');
  if (colon >= 0) {
    const prefix = raw.slice(0, colon).trim();
    const rest = raw.slice(colon + 1);
    if (RULE_PREFIX.test(prefix)) {
      if (isRule(prefix)) return { raw, rule: prefix, pattern: rest.trim() };
      if (!rest.includes(separator)) {
        throw new GivenError(
          `unknown rule prefix '${prefix}' in the lint option's ignore entry '${raw}' (known: ${KNOWN}).`,
        );
      }
    }
  }
  return { raw, rule: null, pattern: raw.trim() };
}

function isRule(name: string): name is RuleId {
  return (RULES as readonly string[]).includes(name);
}

/** `*` any run of characters, `?` one; everything else, brackets included, only itself. */
function globPattern(glob: string): RegExp {
  const source = glob
    .split(/([*?])/)
    .map((piece) => (piece === '*' ? '.*' : piece === '?' ? '.' : escapedRegExp(piece)))
    .join('');
  return new RegExp(`^${source}$`, 's');
}

function reportOrder(a: LintFinding, b: LintFinding): number {
  return (
    rank(a) - rank(b) ||
    compare(a.location?.relpath ?? '', b.location?.relpath ?? '') ||
    (a.location?.line ?? 0) - (b.location?.line ?? 0) ||
    compare(a.rule, b.rule) ||
    compare(a.subject, b.subject)
  );
}

function rank(finding: LintFinding): number {
  return finding.severity === 'error' ? 0 : 1;
}
