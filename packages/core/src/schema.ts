// The report JSON's types, generated from pytest-given's report-v1.schema.json, which stays the
// authority. Field names keep the schema's snake_case.
import type { Scenario } from './schema.generated.ts';

export type * from './schema.generated.ts';

export const REPORT_SCHEMA_URL =
  'https://nwilbert.github.io/pytest-given/latest/schemas/report-v1.schema.json';

/** What names a scenario across reports: a case's node ID, else the scenario's ID. */
export function scenarioName(scenario: Scenario): string {
  return scenario.case_identity?.node_id ?? scenario.id;
}

/** Every step, reported or captured, depth-first. */
export function allSteps<S extends { children: S[] }>(steps: S[]): S[] {
  return steps.flatMap((step) => [step, ...allSteps(step.children)]);
}
