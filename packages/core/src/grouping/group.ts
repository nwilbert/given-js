// The grouping pass: a test.for's cases collapsed into one scenario with a parameter table.
// A port of pytest-given's grouping/group.py.
import type { ScenarioResult } from '../capture.ts';
import { invariant } from '../errors.ts';
import { scenarioKey } from '../capture.ts';
import type { TermResolver } from '../glossary/terms.ts';
import type {
  CaseIdentity,
  ErrorInfo,
  Narration,
  ParameterTable,
  SourceLocation,
  Status,
  Step,
} from '../schema.ts';
import { checkRowValues, checkSameTemplate, checkTitlePhrases } from './checks.ts';
import { ColumnBuilder, narratedOrder } from './columns.ts';
import { buildGroup, type GroupCase } from './context.ts';
import { paramFormats, templatizeSteps, templatizeTitle } from './templatize.ts';
import { parseTemplateTitle, parseTitle, type TitlePart } from './title.ts';

/** One scenario test as report building sees it, before grouping. */
export interface CaseInput {
  result: ScenarioResult;
  /** The test file's path relative to the project root, POSIX. */
  relpath: string;
  /** The scenario `id`. */
  id: string;
  /** The declared title, with any ` (n)` its id got. */
  title: string;
  /** The title a per-case scenario shows: the runner's formatted one. */
  shown: string;
  case: CaseIdentity | null;
  error: ErrorInfo | null;
  /** Where the scenario(…) call is. */
  source: SourceLocation | null;
  /** ` (file:line)` of the scenario(…) call, for messages. */
  at: string;
}

export interface GroupedScenario {
  kind: 'grouped';
  anchor: CaseInput;
  narration: Narration;
  steps: Step[];
  table: ParameterTable;
  status: Status;
  durationMs: number;
}

/** The inputs with each groupable test.for's cases replaced by one grouped scenario, in order. */
export function groupScenarios(
  inputs: CaseInput[],
  warnings: string[],
  resolveTerm: TermResolver,
): (CaseInput | GroupedScenario)[] {
  const groups = new Map<string, CaseInput[]>();
  const out: (CaseInput | GroupedScenario | string)[] = [];
  const warned = new Set<string>();
  for (const input of inputs) {
    const { meta, row } = input.result;
    if (!row || !meta.groupCases) {
      out.push(input);
      continue;
    }
    const key = scenarioKey(input.result);
    if (meta.title === null) {
      if (!warned.has(key)) {
        warned.add(key);
        warnings.push(
          `the title of ${input.id} could not be read, so its cases report one scenario each.`,
        );
      }
      out.push(input);
      continue;
    }
    const members = groups.get(key);
    if (members) members.push(input);
    else {
      groups.set(key, [input]);
      out.push(key);
    }
  }
  return out.map((entry) =>
    typeof entry === 'string' ? grouped(groups.get(entry) ?? [], resolveTerm) : entry,
  );
}

function grouped(inputs: CaseInput[], resolveTerm: TermResolver): GroupedScenario {
  const anchor = inputs[0];
  invariant(anchor, 'a group without cases');
  const rowKeys = anchor.result.meta.rowKeys ?? Object.keys(anchor.result.row?.cells ?? {});
  const group = buildGroup(
    { id: anchor.id, rowKeys, at: anchor.at, resolveTerm },
    inputs.map((input): Omit<GroupCase, 'indexed' | 'steps'> => ({
      result: input.result,
      caseId: input.case?.id ?? '',
      nodeId: input.case?.node_id ?? '',
      error: input.error,
    })),
  );
  checkSameTemplate(group);
  checkRowValues(group);
  const title = declaredTitle(anchor, rowKeys);
  checkTitlePhrases(title, group);
  const builder = ColumnBuilder.forParams(group, paramFormats(group));
  const steps = templatizeSteps(group.baseline.result.recorded?.steps ?? [], '', builder);
  const narration = templatizeTitle(title, group.resolveTerm, group.id);
  const table = builder.table(narratedOrder(narration, steps));
  return {
    kind: 'grouped',
    anchor,
    narration,
    steps,
    table,
    status: rolledUp(table.cases.map((c) => c.status)),
    durationMs: inputs.reduce((sum, input) => sum + input.result.durationMs, 0),
  };
}

function declaredTitle({ title, result }: CaseInput, rowKeys: string[]): TitlePart[] {
  const { titlePieces, title: declared } = result.meta;
  if (!titlePieces) return parseTitle(title, rowKeys);
  // What its id got behind the declared title.
  const number = title.slice(declared?.length);
  return parseTemplateTitle([...titlePieces, { literal: number }], rowKeys);
}

const PRECEDENCE: Status[] = ['failed', 'error', 'xfailed', 'passed'];

/** A group whose cases are all skipped is skipped. */
function rolledUp(statuses: Status[]): Status {
  return PRECEDENCE.find((status) => statuses.includes(status)) ?? 'skipped';
}
