// How a run's findings print: pytest-given's lint/summary.py, its order as applyConfig gave it.
import type { LintFinding } from './catalog.ts';

export function lintSummary(findings: LintFinding[]): {
  title: string;
  rows: string[];
  errors: number;
} {
  const errors = findings.filter((finding) => finding.severity === 'error').length;
  if (findings.length === 0) return { title: 'narration lint (no findings)', rows: [], errors };
  // Padded to the widest in this run, so a short run carries no blanks for a rule it never hit.
  const ruleWidth = Math.max(...findings.map((finding) => finding.rule.length));
  const subjectWidth = Math.max(...findings.map((finding) => finding.subject.length));
  const rows = findings.map(
    (finding) =>
      `${finding.severity.toUpperCase().padEnd(5)} ${finding.rule.padEnd(ruleWidth)}  ` +
      `${finding.subject.padEnd(subjectWidth)}  ${finding.message}${locationSuffix(finding)}`,
  );
  return {
    title: `narration lint (${plural(findings.length, 'finding')}, ${plural(errors, 'error')})`,
    rows,
    errors,
  };
}

function locationSuffix({ location }: LintFinding): string {
  if (!location) return '';
  const name = location.relpath.slice(location.relpath.lastIndexOf('/') + 1);
  return ` (${name}:${String(location.line)})`;
}

function plural(count: number, noun: string): string {
  return `${String(count)} ${noun}${count === 1 ? '' : 's'}`;
}
