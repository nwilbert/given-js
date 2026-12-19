// The narration lint as one pass: every rule not set off, resolved against the option.
import type { Report } from '../schema.ts';
import { type LintFinding, RULES, type StepSources } from './catalog.ts';
import { applyConfig, lintConfig, type LintOption } from './config.ts';
import { runRules } from './rules.ts';

export function lintReport(
  report: Report,
  sources: StepSources,
  option: LintOption | undefined,
): LintFinding[] {
  const config = lintConfig(option);
  const enabled = new Set(RULES.filter((rule) => config.severities[rule] !== 'off'));
  return applyConfig(runRules(report, sources, enabled), config);
}
