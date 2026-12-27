// Core's schema/report-v1.schema.json is the copy of pytest-given's published report schema that
// src/schema.generated.ts is generated from.
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { ParameterTable, Report } from '../packages/core/src/schema.ts';

const schema: unknown = JSON.parse(
  readFileSync(new URL('../packages/core/schema/report-v1.schema.json', import.meta.url), 'utf8'),
);
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema as object);

/** What pytest-given would refuse in the report: by the schema, else by its reader's own rules. */
export function validateReport(report: unknown): string[] {
  if (validate(report)) return readerProblems(report as Report);
  return (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? ''}`);
}

/**
 * The rules of pytest-given's model/documents.py and model/schema.py that the schema cannot state,
 * so a test meets them without uv. `pnpm test:render` runs the reader itself.
 */
function readerProblems({ scenarios, glossary }: Report): string[] {
  const identities = scenarios.map((s) => s.case_identity?.node_id ?? s.id);
  return [
    ...scenarios.flatMap((s) => (s.parameters ? tableProblems(s.id, s.parameters) : [])),
    ...repeated(scenarios.map((s) => s.slug)).map(
      (slug) => `slug '${slug}' is shared by more than one scenario`,
    ),
    ...repeated(identities).map(
      (identity) => `scenario identity '${identity}' is shared by more than one scenario`,
    ),
    ...(glossary?.terms ?? []).flatMap(({ id, definition }) => {
      if (!definition) return [];
      const spelled = definition.parts
        .map((p) => ('value' in p ? p.value : `**${p.display}**`))
        .join('');
      if (spelled === definition.text) return [];
      return [`term '${id}': the definition's parts spell '${spelled}', not '${definition.text}'`];
    }),
  ];
}

function tableProblems(scenarioId: string, { cases, columns }: ParameterTable): string[] {
  return [
    ...repeated(cases.map((c) => c.id)).map(
      (id) => `${scenarioId}: case ID '${id}' repeats in the parameter table`,
    ),
    ...repeated(columns.map((c) => c.id)).map(
      (id) => `${scenarioId}: column ID '${id}' repeats in the parameter table`,
    ),
    ...columns
      .filter((c) => c.kind === 'param' && /^(derived|attachment):/.test(c.id))
      .map(
        (c) =>
          `${scenarioId}: param column ID '${c.id}' takes a prefix reserved for generated columns`,
      ),
  ];
}

function repeated(values: string[]): string[] {
  return [...new Set(values.filter((value, i) => values.indexOf(value) !== i))];
}
