// A step's attachments, any whose payload varies promoted to a column. A port of pytest-given's
// grouping/attachments.py: paired by label, then by occurrence among one label's attachments.
import type { CapturedAttachment, CapturedStep } from '../capture.ts';
import type { Attachment, StepAttachment } from '../schema.ts';
import type { ColumnBuilder } from './columns.ts';
import type { StepPath } from './context.ts';

type ByLabel = Map<string, CapturedAttachment[]>;

export function templatizeAttachments(
  step: CapturedStep,
  path: StepPath,
  builder: ColumnBuilder,
): StepAttachment[] {
  const baseline = byLabel(step);
  const others = new Map(
    builder.group.comparable.map((c) => [c.nodeId, byLabel(c.indexed.get(path))]),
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
  return out;
}

export function byLabel(step: CapturedStep | undefined): ByLabel {
  const out: ByLabel = new Map();
  for (const a of step?.attachments ?? []) out.set(a.label, [...(out.get(a.label) ?? []), a]);
  return out;
}

function promoteOccurrence(
  attachment: CapturedAttachment,
  occurrence: number,
  others: Map<string, ByLabel>,
  builder: ColumnBuilder,
): StepAttachment {
  const theirs = new Map(
    [...others].map(([nodeId, labels]) => [nodeId, labels.get(attachment.label)?.[occurrence]]),
  );
  const same = [...theirs.values()].every(
    (other) =>
      other?.content === attachment.content && other.contentType === attachment.contentType,
  );
  if (same) return toAttachment(attachment);
  const column = builder.newColumn('attachment', attachment.label);
  for (const [nodeId, other] of theirs)
    builder.setCell(column.id, nodeId, other ? toAttachment(other) : null);
  return { label: column.name, content_type: attachment.contentType, column_id: column.id };
}

/** Occurrences past the baseline's own count: a column each, no badge on the grouped step. */
function promoteExtraOccurrences(
  label: string,
  baseline: ByLabel,
  others: Map<string, ByLabel>,
  builder: ColumnBuilder,
): void {
  const most = Math.max(0, ...[...others.values()].map((labels) => labels.get(label)?.length ?? 0));
  for (let occurrence = baseline.get(label)?.length ?? 0; occurrence < most; occurrence++) {
    const column = builder.newColumn('attachment', label);
    for (const [nodeId, labels] of others) {
      const other = labels.get(label)?.[occurrence];
      builder.setCell(column.id, nodeId, other ? toAttachment(other) : null);
    }
  }
}

export function toAttachment(a: CapturedAttachment): Attachment {
  return { label: a.label, content: a.content, content_type: a.contentType };
}
