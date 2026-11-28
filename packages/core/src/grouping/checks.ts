// The authoring forms a grouped scenario would misreport, each failing the run with its fix.
// A port of pytest-given's grouping/checks.py.
import type { CapturedValue } from '../capture.ts';

/** The column name for a varying hole about to be promoted. */
export function checkPromotable(part: CapturedValue): string {
  return part.expression ?? 'value';
}
