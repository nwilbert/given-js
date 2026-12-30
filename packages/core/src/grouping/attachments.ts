// A step's attachments, any whose payload varies promoted to a column. A port of pytest-given's
// grouping/attachments.py: paired by label, then by occurrence among one label's attachments.
import type { CapturedAttachment, CapturedStep } from '../capture.ts';
import { storedPath } from '../images.ts';
import type { Attachment, FileAttachment, StepAttachment } from '../schema.ts';
import type { ColumnBuilder } from './columns.ts';
import { type GroupCase, hasPassed, stepsAt } from './context.ts';

type ByLabel = Map<string, CapturedAttachment[]>;
type OfCases = Map<GroupCase, ByLabel>;

export function templatizeAttachments(
  step: CapturedStep,
  index: number,
  builder: ColumnBuilder,
): StepAttachment[] {
  const baseline = byLabel(step);
  const others: OfCases = new Map(
    stepsAt(builder.group, index).map(([c, other]) => [c, byLabel(other)]),
  );
  const out: StepAttachment[] = [];
  const seen = new Map<string, number>();
  for (const attachment of step.attachments) {
    const occurrence = seen.get(attachment.label) ?? 0;
    seen.set(attachment.label, occurrence + 1);
    out.push(promoteOccurrence(attachment, occurrence, others, builder));
    if (occurrence === (baseline.get(attachment.label)?.length ?? 0) - 1) {
      promoteExtraOccurrences(attachment.label, baseline, others, builder);
    }
  }
  // Rule 5 leaves only those of a case that did not pass.
  for (const label of new Set([...others.values()].flatMap((labels) => [...labels.keys()]))) {
    if (!baseline.has(label)) promoteExtraOccurrences(label, baseline, others, builder);
  }
  return out;
}

export function byLabel(step: CapturedStep | undefined): ByLabel {
  const out: ByLabel = new Map();
  for (const a of step?.attachments ?? []) out.set(a.label, [...(out.get(a.label) ?? []), a]);
  return out;
}

export function toAttachment(a: CapturedAttachment): Attachment | FileAttachment {
  if ('sha256' in a) {
    const { label, contentType, sha256 } = a;
    return { label, content_type: contentType, path: storedPath(a), sha256 };
  }
  return { label: a.label, content: a.content, content_type: a.contentType };
}

function promoteOccurrence(
  attachment: CapturedAttachment,
  occurrence: number,
  others: OfCases,
  builder: ColumnBuilder,
): StepAttachment {
  const theirs = [...others].map(
    ([c, labels]) => [c, labels.get(attachment.label)?.[occurrence]] as const,
  );
  // A case that did not pass may have stopped before it came to attach.
  const same = theirs.every(([c, other]) =>
    other
      ? other.contentType === attachment.contentType && payload(other) === payload(attachment)
      : !hasPassed(c),
  );
  if (same) return toAttachment(attachment);
  const column = attachmentColumn(builder, attachment.label, theirs);
  return { label: column.name, content_type: attachment.contentType, column_id: column.id };
}

/** What tells one attachment from another of its type. */
function payload(a: CapturedAttachment): string {
  return 'sha256' in a ? a.sha256 : a.content;
}

/** Occurrences past the baseline's own count: a column each, no badge on the grouped step. */
function promoteExtraOccurrences(
  label: string,
  baseline: ByLabel,
  others: OfCases,
  builder: ColumnBuilder,
): void {
  const most = Math.max(0, ...[...others.values()].map((labels) => labels.get(label)?.length ?? 0));
  for (let occurrence = baseline.get(label)?.length ?? 0; occurrence < most; occurrence++) {
    const cells = [...others].map(([c, labels]) => [c, labels.get(label)?.[occurrence]] as const);
    attachmentColumn(builder, label, cells);
  }
}

/** A new attachment column, with each case's attachment, or none, as its cell. */
function attachmentColumn(
  builder: ColumnBuilder,
  label: string,
  cells: Iterable<readonly [GroupCase, CapturedAttachment | undefined]>,
) {
  const column = builder.newColumn('attachment', label);
  for (const [c, other] of cells) {
    builder.setCell(column.id, c.nodeId, other ? toAttachment(other) : null);
  }
  return column;
}
