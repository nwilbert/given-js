// What a scenario's cases share before they are grouped: one set of columns, the runner's project
// among them.
import {
  type CaseRow,
  piecesText,
  scenarioKey,
  type ScenarioResult,
  type TitlePiece,
} from '../capture.ts';
import { GroupingError } from './errors.ts';

/**
 * The results with every grouped scenario's rows in the first one's key order, and the project as the
 * first parameter of a scenario that ran in several.
 */
export function withSharedColumns(results: ScenarioResult[]): ScenarioResult[] {
  const scenarios = Map.groupBy(results, scenarioKey);
  const projects = new Map(
    [...scenarios].map(([key, cases]) => [key, new Set(cases.map((c) => c.project)).size]),
  );
  return results.map((result) => {
    const key = scenarioKey(result);
    const aligned = alignedRow(result, scenarios.get(key)?.[0]?.row ?? null);
    const row = (projects.get(key) ?? 0) > 1 ? rowInProject(result, aligned) : aligned;
    return row === result.row ? result : { ...result, row };
  });
}

/**
 * The row in the first one's key order, which the case ID joins its cells in. Rows with other keys
 * are refused where they share a parameter table, and left as they are where each is a scenario.
 */
function alignedRow(result: ScenarioResult, first: CaseRow | null): CaseRow | null {
  const { row } = result;
  if (!row || !first || row === first) return row;
  const { cells } = row;
  const keys = Object.keys(first.cells);
  if (Object.keys(cells).length !== keys.length || !keys.every((key) => key in cells)) {
    if (!isGrouped(result)) return row;
    throw new GroupingError(
      `the rows of "${piecesText(declaredTitle(result))}" have different keys (${keys.join(', ')}, then ${Object.keys(cells).join(', ')}). Give every row the same keys, which become the parameter table’s columns.`,
    );
  }
  return { ...row, cells: Object.fromEntries(keys.map((key) => [key, cells[key] ?? ''])) };
}

function rowInProject(result: ScenarioResult, row: CaseRow | null): CaseRow {
  // Playwright allows one project without a name.
  const project = result.project === '' ? '(unnamed)' : (result.project ?? '');
  if (row && 'project' in row.cells) {
    throw new GroupingError(
      `a row of "${piecesText(declaredTitle(result))}" has the key project, which is the column of the project its tests ran in. Rename the row key.`,
    );
  }
  const customId = row?.customId ?? null;
  return {
    cells: { project, ...row?.cells },
    customId: customId === null ? null : `${project}, ${customId}`,
  };
}

/** Whether the result is a case of a grouped scenario: a declined merge, or a title not read, keeps it apart. */
export function isGrouped({ row, meta }: ScenarioResult): boolean {
  return row !== null && meta.groupCases && meta.title !== null;
}

/** The title as declared, or as the runner formatted it where the source could not be read. */
export function declaredTitle({ title, meta }: ScenarioResult): TitlePiece[] {
  return meta.title ?? [{ literal: title }];
}
