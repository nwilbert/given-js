// The parameter table a group accumulates: typed columns and their cells. A port of
// pytest-given's grouping/columns.py.
import type {
  Attachment,
  ColumnKind,
  Narration,
  ParameterColumn,
  ParameterTable,
  ParamValue,
  Step,
} from '../schema.ts';
import { invariant } from '../errors.ts';
import type { Group, GroupCase } from './context.ts';

export type CellValue = ParamValue | Attachment;

export class ColumnBuilder {
  readonly group: Group;
  private readonly columns: ParameterColumn[] = [];
  private readonly cells = new Map<string, Map<string, CellValue>>();
  private readonly counts = new Map<ColumnKind, number>();
  private readonly takenNames = new Set<string>();
  private readonly sharedDerivedColumns = new Map<string, ParameterColumn>();

  constructor(group: Group) {
    this.group = group;
  }

  /** A builder holding the row's columns, filled first, so the walk compares against them. */
  static forParams(group: Group, formatted: Map<string, Map<string, string>>): ColumnBuilder {
    const builder = new ColumnBuilder(group);
    for (const key of group.rowKeys) builder.newColumn('param', key);
    for (const c of group.cases) {
      for (const key of group.rowKeys) {
        const cell = c.result.row?.cells[key] ?? null;
        builder.setCell(key, c.nodeId, formatted.get(key)?.get(c.nodeId) ?? cell);
      }
    }
    return builder;
  }

  /** A `param` column's id is its key; generated ones are `derived:0`, `attachment:0`, …. */
  newColumn(kind: ColumnKind, name: string): ParameterColumn {
    let id = name;
    if (kind !== 'param') {
      const index = this.counts.get(kind) ?? 0;
      this.counts.set(kind, index + 1);
      id = `${kind}:${String(index)}`;
    }
    const column: ParameterColumn = { id, name: this.uniqueName(name), kind };
    this.columns.push(column);
    this.cells.set(id, new Map());
    return column;
  }

  setCell(columnId: string, nodeId: string, value: CellValue): void {
    this.cells.get(columnId)?.set(nodeId, value);
  }

  derived(name: string, cells: Map<string, CellValue>): ParameterColumn {
    const column = this.newColumn('derived', name);
    for (const [nodeId, cell] of cells) this.setCell(column.id, nodeId, cell);
    return column;
  }

  /** One `derived` column per name and cells, for phrased slots that share their Boolean. */
  sharedDerived(name: string, cells: Map<string, CellValue>): ParameterColumn {
    const key = JSON.stringify([name, [...cells]]);
    let column = this.sharedDerivedColumns.get(key);
    if (!column) {
      column = this.derived(name, cells);
      this.sharedDerivedColumns.set(key, column);
    }
    return column;
  }

  /** Whether every case's cell in the column already prints what that case's slot needs. */
  readsAs(columnId: string, slotCells: Map<string, CellValue>): boolean {
    const cells = this.cells.get(columnId);
    return [...slotCells].every(
      ([nodeId, cell]) => cellText(cells?.get(nodeId) ?? null) === cellText(cell),
    );
  }

  /** The finished table, columns in the order a reader meets them. */
  table(narrated: string[]): ParameterTable {
    const rank = new Map(narrated.map((id, index) => [id, index]));
    let behind = -1;
    const keys = new Map<string, [number, number]>();
    this.columns.forEach((column, emitted) => {
      behind = rank.get(column.id) ?? behind;
      keys.set(column.id, [behind, emitted]);
    });
    const order = (c: ParameterColumn) => keys.get(c.id) ?? [0, 0];
    const columns = [...this.columns].sort(
      (a, b) => order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1],
    );
    return { columns, cases: this.group.cases.map((c) => this.row(c, columns)) };
  }

  private row(c: GroupCase, columns: ParameterColumn[]) {
    const result = c.result;
    return {
      id: c.caseId,
      node_id: c.nodeId,
      values: columns.map((column) => this.cells.get(column.id)?.get(c.nodeId) ?? null),
      status: result.status,
      error: c.error,
      custom_id: result.row?.customId != null,
      reason: result.reason,
    };
  }

  private uniqueName(name: string): string {
    let candidate = name;
    for (let suffix = 2; this.takenNames.has(candidate); suffix++)
      candidate = `${name} #${String(suffix)}`;
    this.takenNames.add(candidate);
    return candidate;
  }
}

/** A param cell as text, for comparing with what a slot rendered. */
export function cellText(cell: CellValue): string {
  invariant(cell === null || typeof cell !== 'object', 'a param column holds no attachment');
  return cell === null ? '' : String(cell);
}

/** Column ids in the order a reader meets them: the title, then each step and its attachments. */
export function narratedOrder(title: Narration, steps: Step[]): string[] {
  const order = new Set<string>();
  const visit = (narration: Narration, attachments: Step['attachments']) => {
    for (const part of narration.parts) if ('column_id' in part) order.add(part.column_id);
    for (const a of attachments) if ('column_id' in a) order.add(a.column_id);
  };
  visit(title, []);
  const walk = (list: Step[]) => {
    for (const step of list) {
      visit(step.narration, step.attachments);
      walk(step.children);
    }
  };
  walk(steps);
  return [...order];
}
