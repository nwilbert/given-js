// The narration lint as one pass: every rule not set off, resolved against the option.
import type { Report } from '../schema.ts';
import { type LintFinding, RULES } from './catalog.ts';
import { applyConfig, lintConfig, type LintOption } from './config.ts';
import type { NarrationFacts } from './facts.ts';
import { runRules } from './rules.ts';

export function lintReport(
  report: Report,
  facts: NarrationFacts,
  option: LintOption | undefined,
  separator: string,
): LintFinding[] {
  const config = lintConfig(option, separator);
  const enabled = new Set(RULES.filter((rule) => config.severities[rule] !== 'off'));
  return applyConfig(runRules(report, facts, enabled), config);
}
