// The authoring forms a grouped scenario would misreport, each failing the run with its
// TypeScript fix. A port of pytest-given's grouping/checks.py, which numbers the rules.
import { isDeepStrictEqual } from 'node:util';
import {
  type CapturedPart,
  type CapturedStep,
  type CapturedTerm,
  type CapturedValue,
  hasSubstitutions,
  narrationText,
  tagOf,
} from '../capture.ts';
import { isIdentifier } from '../identifier.ts';
import { byLabel } from './attachments.ts';
import { type Group, type GroupCase, type PartSite, partsAt } from './context.ts';
import { GroupingError } from './errors.ts';
import type { TitlePart } from './title.ts';

const PER_CASE = 'scenario({ groupCases: false }) to report one scenario per case';

const GENERATED_PREFIXES = ['derived:', 'attachment:'];

/** Rules 6 and 1: every passed case narrates the baseline's template. */
export function checkSameTemplate(group: Group): void {
  const baseline = [...group.baseline.indexed];
  const shape = shapeOf(group.baseline);
  for (const c of group.comparable) {
    if (c === group.baseline) continue;
    if (shapeOf(c) !== shape) {
      throw divergence(c, 'a different step structure', group);
    }
    for (const [path, step] of baseline) {
      const other = c.indexed.get(path);
      if (other) checkNarration(c, step, other, group);
    }
  }
  // A case that did not pass is held to the steps it shares with the baseline, up to where it
  // parts from it: from there on it stopped, and its own error says why.
  for (const c of group.cases) {
    if (c.result.status === 'passed' || c === group.baseline) continue;
    const steps = [...c.indexed];
    for (const [i, [path, step]] of baseline.entries()) {
      const [otherPath, other] = steps[i] ?? [];
      if (!other || otherPath !== path || other.phase !== step.phase) break;
      checkNarration(c, step, other, group);
    }
  }
}

/** A param column's id is its row key, so no key may look like a generated column's id. */
export function checkRowKeys(group: Group): void {
  for (const key of group.rowKeys) {
    const prefix = GENERATED_PREFIXES.find((p) => key.startsWith(p));
    if (prefix === undefined) continue;
    throw error(
      group,
      `the row key '${key}' in '${group.id}' starts with '${prefix}', which the parameter table keeps for the columns it generates. Rename the row key, or use ${PER_CASE}.`,
    );
  }
}

/** Rule 3: a substitution naming a row key narrates exactly what the row holds. */
export function checkRowValues(group: Group): void {
  for (const c of group.comparable) {
    for (const step of c.indexed.values()) {
      for (const part of step.narration.parts) {
        if (part.kind !== 'value' || part.expression === null) continue;
        if (!group.rowKeys.includes(part.expression) || part.rowRendered === null) continue;
        if (part.rendered === part.rowRendered) continue;
        throw error(
          group,
          `'${part.expression}' in '${group.id}' matches a row key but narrates a value that row does not hold (case [${c.caseId}] narrates '${part.rendered}') — the cell and the step would disagree. Either a local rebinds the row key, in which case rename the local; or the body changes the value before narrating it, in which case bind the result to its own name and narrate that.`,
        );
      }
    }
  }
}

/** Rule 2, and an unread substitution: a varying substitution about to become a column needs a bare name. */
export function checkPromotable(part: CapturedValue, site: PartSite, group: Group): string {
  const expression = part.expression;
  if (expression === null) {
    const reasons = [...new Set(group.cases.flatMap((c) => c.result.recorded?.unread ?? []))];
    throw error(
      group,
      `a substitution in '${group.id}' varies across cases, but its source could not be read (${reasons.join('; ') || 'no call site'}), so nothing names its column. Use ${PER_CASE}.`,
    );
  }
  if (isIdentifier(expression)) return expression;
  const fix =
    site.phase === 'then'
      ? 'add the expected outcome to the rows as a column of its own; otherwise bind it to a local and narrate that'
      : 'bind it to a local and narrate that';
  const local = '${value}';
  throw error(
    group,
    `'${expression}' in '${group.id}' varies across cases — ${fix}: const value = ${expression}; ${tagOf(site.phase)}\`… ${local} …\`.`,
  );
}

/** Rule 4: a term ref names the same term and reads the same in every passed case. */
export function checkConstantTerm(part: CapturedTerm, site: PartSite, group: Group): void {
  for (const [, other] of partsAt(group, site)) {
    if (other.kind === 'term' && other.name === part.name && other.display === part.display) {
      continue;
    }
    const [handle, value] = splitCall(part.expression) ?? ['Term', 'value'];
    throw error(
      group,
      `the term ref ${part.expression ?? part.display} in '${group.id}' varies across cases — a term ref must name the same term and read the same in every case. Split the term ref from the value: ${tagOf(site.phase)}\`\${${handle}} \${${value}} …\`, or use ${PER_CASE}.`,
    );
  }
}

/** `terms.guest(name)` as its handle and its argument, the fix-it's own names; else null. */
function splitCall(expression: string | null): [string, string] | null {
  const call = /^([\p{ID_Start}$_][\p{ID_Continue}$.]*)\((.+)\)$/u.exec(expression ?? '');
  return call?.[1] && call[2] ? [call[1], call[2]] : null;
}

/** Rule 5: a step attaches the same labels in every passed case. */
export function checkAttachmentLabels(step: CapturedStep, path: string, group: Group): void {
  const baseline = new Set(byLabel(step).keys());
  for (const c of group.comparable) {
    const other = new Set(byLabel(c.indexed.get(path)).keys());
    const differing = [...baseline, ...other].filter((l) => !(baseline.has(l) && other.has(l)));
    const label = differing.sort()[0];
    if (label === undefined) continue;
    throw error(
      group,
      `attachment label '${label}' in '${group.id}' is attached in case [${c.caseId}] but not case [${group.baseline.caseId}] (or the other way round) — a label names the payload and must read the same in every case. Use a constant label and let the content vary: attach('<constant>', …).`,
    );
  }
}

/** Rule 7: a conditional in a title words a Boolean, so every case's row value is one. */
export function checkTitlePhrases(parts: TitlePart[], group: Group): void {
  for (const part of parts) {
    if (part.kind !== 'slot' || !part.phrases) continue;
    for (const c of group.comparable) {
      const value = c.result.row?.cells[part.name];
      if (typeof value === 'boolean') continue;
      throw error(
        group,
        `${part.token} in the title of '${group.id}' words a Boolean, but case [${c.caseId}] binds it to '${String(value)}'. Make the row value a Boolean, or drop the phrase and let the column hold the value.`,
      );
    }
  }
}

/** A grouped title shows its term refs once, for every case. */
export function checkTitleTerms(group: Group): void {
  const [first, ...others] = group.cases.map((c) => c.result.meta.title ?? []);
  for (const [i, piece] of (first ?? []).entries()) {
    if (!('term' in piece)) continue;
    if (others.every((title) => isDeepStrictEqual(title[i], piece))) continue;
    throw error(
      group,
      `the term ref ${piece.substitution} in the title of '${group.id}' varies across cases — a term ref must name the same term and read the same in every case. Give the row a key for it and name that, or use ${PER_CASE}.`,
    );
  }
}

/** Each step's path and phase: the tree's structure without its narration. */
function shapeOf(c: GroupCase): string {
  return [...c.indexed].map(([path, step]) => `${path}:${step.phase}`).join(' ');
}

function checkNarration(c: GroupCase, step: CapturedStep, other: CapturedStep, group: Group): void {
  const ours = step.narration;
  const theirs = other.narration;
  if (!hasSubstitutions(ours) && !hasSubstitutions(theirs)) {
    if (narrationText(ours) === narrationText(theirs)) return;
    throw error(
      group,
      `step narration in '${group.id}' varies across cases but records no substitutions — a plain string bakes case [${group.baseline.caseId}]'s values. Use a tagged template: ${tagOf(step.phase)}\`…\`, or ${PER_CASE}.`,
    );
  }
  const difference = narrationDifference(ours.parts, theirs.parts);
  if (difference) throw divergence(c, `${difference} in its ${step.phase} step`, group);
}

type PartKey = [kind: string, label: string, detail: string];

/** A part reduced to its template: never what it rendered, which grouping promotes. */
function partKey(part: CapturedPart): PartKey {
  if (part.kind === 'literal') return ['literal', part.value, ''];
  if (part.kind === 'term') return ['term', part.expression ?? part.name, ''];
  const detail = part.literal
    ? 'literal'
    : part.phrases
      ? `${part.phrases.true}|${part.phrases.false}`
      : '';
  return ['value', part.expression ?? '', detail];
}

function narrationDifference(ours: CapturedPart[], theirs: CapturedPart[]): string | null {
  const a = ours.map(partKey);
  const b = theirs.map(partKey);
  if (a.map((k) => k[0]).join() !== b.map((k) => k[0]).join()) {
    return 'a differently shaped narration';
  }
  for (const [i, key] of a.entries()) {
    const other = b[i];
    if (!other || key.join('\0') === other.join('\0')) continue;
    if (key[1] === other[1]) return `a different formatting of '${key[1]}'`;
    if (key[0] === 'literal') return `different wording ('${key[1]}' vs '${other[1]}')`;
    return `a different expression ('${key[1]}' vs '${other[1]}')`;
  }
  return null;
}

function divergence(c: GroupCase, difference: string, group: Group): GroupingError {
  return error(
    group,
    `case [${c.caseId}] of '${group.id}' narrates ${difference} than case [${group.baseline.caseId}] — a grouped scenario renders one tree for every row, so the cases cannot be merged honestly. Use ${PER_CASE}.`,
  );
}

function error(group: Group, body: string): GroupingError {
  return new GroupingError(`${body}${group.at}`);
}
