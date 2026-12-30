// The baseline walk: what every case that shares a step narrates alike stays inline, and anything
// that varies becomes a column plus a placeholder pointing at it. A port of pytest-given's
// grouping/templatize.py.
import type { CapturedPart, CapturedStep, CapturedValue } from '../capture.ts';
import { builtFrom } from '../origins.ts';
import type { TermResolver } from '../glossary/terms.ts';
import type {
  CellValue,
  Narration,
  NarrationPart,
  NarrationPlaceholder,
  ParameterColumn,
  Step,
} from '../schema.ts';
import { templatizeAttachments } from './attachments.ts';
import {
  checkAttachmentLabels,
  checkConstantTerm,
  isPromotable,
  unpromotableError,
} from './checks.ts';
import { cellText, type ColumnBuilder } from './columns.ts';
import { type Group, hasPassed, type PartSite, partsAt } from './context.ts';
import type { TitlePart } from './title.ts';

export function templatizeSteps(builder: ColumnBuilder): Step[] {
  return builder.group.baseline.steps.map((step, index) => {
    checkAttachmentLabels(step, index, builder.group);
    const narration = templatizeNarration(step, index, builder);
    return builtFrom(step, narration, templatizeAttachments(step, index, builder));
  });
}

/** A title's narration, its term refs resolved; `where` locates a term ref's refusal. */
export function templatizeTitle(
  parts: TitlePart[],
  resolveTerm: TermResolver,
  where: string,
): Narration {
  return narrationOf(
    parts.map((part): NarrationPart => {
      if (part.kind === 'literal') return { value: part.value };
      if (part.kind === 'term') return resolveTerm(part.name, part.display, where);
      return { name: part.name, column_id: part.name, literal: false, phrases: part.phrases };
    }),
  );
}

/**
 * The rendering each row column's cells take: the one every slot bound to it agrees on in each
 * case, where that differs from the plain cell. A cell is what row hover substitutes into the
 * slots pointing at it, so it has to read the way they did.
 */
export function paramFormats(group: Group): Map<string, Map<string, string>> {
  const formats = new Map<string, Map<string, string>>();
  for (const key of group.rowKeys) {
    const renderings = new Map<string, string>();
    let agrees = true;
    let differs = false;
    for (const c of group.cases) {
      const seen = new Set<string>();
      for (const step of c.steps) {
        for (const part of step.narration.parts) {
          if (
            part.kind === 'value' &&
            part.expression === key &&
            !part.phrases &&
            part.rowRendered !== null
          ) {
            seen.add(part.rowRendered);
          }
        }
      }
      if (seen.size > 1) agrees = false;
      const [rendering] = seen;
      if (rendering === undefined) continue;
      renderings.set(c.nodeId, rendering);
      if (rendering !== cellText(c.result.row?.cells[key] ?? null)) differs = true;
    }
    if (agrees && differs) formats.set(key, renderings);
  }
  return formats;
}

/** A narration with its text derived from its parts; a narration without substitutions keeps none. */
export function narrationOf(parts: NarrationPart[]): Narration {
  const text = parts.map(partText).join('');
  return { text, parts: parts.every((part) => 'value' in part) ? [] : parts };
}

function templatizeNarration(step: CapturedStep, index: number, builder: ColumnBuilder): Narration {
  return narrationOf(
    step.narration.parts.map((part, i) =>
      templatizePart(part, { step: index, part: i, phase: step.phase }, builder),
    ),
  );
}

function templatizePart(part: CapturedPart, site: PartSite, builder: ColumnBuilder): NarrationPart {
  if (part.kind === 'literal') return { value: part.value };
  if (part.kind === 'term') {
    checkConstantTerm(part, site, builder.group);
    return builder.group.resolveTerm(part.name, part.display, builder.group.id);
  }
  const cells = caseCells(site, builder);
  if (part.expression !== null && builder.group.rowKeys.includes(part.expression)) {
    if (builder.readsAs(part.expression, cells)) {
      return placeholder(part, { id: part.expression, name: part.expression });
    }
    return placeholder(part, builder.derived(part.expression, cells));
  }
  const own = cellOf(part);
  const varying = builder.group.cases.filter((c) => (cells.get(c.nodeId) ?? own) !== own);
  if (varying.length === 0) return { rendered: part.rendered };
  if (!isPromotable(part)) {
    if (varying.some(hasPassed)) throw unpromotableError(part, site, builder.group);
    return { rendered: part.rendered };
  }
  const column = part.phrases
    ? builder.sharedDerived(part.expression, cells)
    : builder.derived(part.expression, cells);
  return placeholder(part, column);
}

function caseCells(site: PartSite, builder: ColumnBuilder): Map<string, CellValue> {
  const cells = new Map<string, CellValue>();
  for (const [c, part] of partsAt(builder.group, site)) {
    if (part.kind === 'value') cells.set(c.nodeId, cellOf(part));
  }
  return cells;
}

/** What a column holds for a substitution: the text it rendered, or the Boolean behind a phrase. */
function cellOf(part: CapturedValue): CellValue {
  return part.phrases ? part.rendered === part.phrases.true : part.rendered;
}

/** The name is the column's, so one expression promoted twice points at two columns. */
function placeholder(
  part: CapturedValue,
  column: Pick<ParameterColumn, 'id' | 'name'>,
): NarrationPlaceholder {
  return { name: column.name, column_id: column.id, literal: part.literal, phrases: part.phrases };
}

function partText(part: NarrationPart): string {
  if ('value' in part) return part.value;
  if ('rendered' in part) return part.rendered;
  if ('column_id' in part) {
    return `{${part.phrases ? `${part.phrases.true} / ${part.phrases.false}` : part.name}}`;
  }
  return part.display;
}
