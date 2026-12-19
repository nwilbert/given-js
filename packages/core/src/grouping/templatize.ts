// The baseline walk: what every comparable case shares stays inline, and anything that varies
// becomes a column plus a placeholder pointing at it. A port of pytest-given's
// grouping/templatize.py.
import type { CapturedPart, CapturedStep, CapturedValue } from '../capture.ts';
import { builtFrom } from '../origins.ts';
import type { TermResolver } from '../glossary/terms.ts';
import type {
  Narration,
  NarrationPart,
  NarrationPlaceholder,
  ParameterColumn,
  Step,
} from '../schema.ts';
import { templatizeAttachments } from './attachments.ts';
import { checkAttachmentLabels, checkConstantTerm, checkPromotable } from './checks.ts';
import { type CellValue, cellText, type ColumnBuilder } from './columns.ts';
import { childPath, type Group, type PartSite, partsAt } from './context.ts';
import type { TitlePart } from './title.ts';

export function templatizeSteps(
  steps: CapturedStep[],
  prefix: string,
  builder: ColumnBuilder,
): Step[] {
  return steps.map((step, index) => {
    const path = childPath(prefix, index);
    checkAttachmentLabels(step, path, builder.group);
    return builtFrom(
      {
        phase: step.phase,
        narration: templatizeNarration(step, path, builder),
        children: templatizeSteps(step.children, path, builder),
        attachments: templatizeAttachments(step, path, builder),
        pins: null,
        fixture_name: null,
      },
      step,
    );
  });
}

/** A title's narration, its term tokens resolved; `where` locates a term ref's refusal. */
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
      for (const step of c.indexed.values()) {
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

function templatizeNarration(step: CapturedStep, path: string, builder: ColumnBuilder): Narration {
  return narrationOf(
    step.narration.parts.map((part, index) =>
      templatizePart(part, { path, index, phase: step.phase }, builder),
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
  if ([...cells.values()].every((cell) => cell === own)) return { rendered: part.rendered };
  const expression = checkPromotable(part, site, builder.group);
  const column = part.phrases
    ? builder.sharedDerived(expression, cells)
    : builder.derived(expression, cells);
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
