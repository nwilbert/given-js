// Builders for grouping tests: hand-made test.for cases, as the runner would hand them over.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CapturedAttachment, CapturedPart, CapturedStep } from '../src/capture.ts';
import type { BuildContext, ScenarioResult } from '../src/report/build.ts';
import type { Phase, Status } from '../src/schema.ts';

export const root = fileURLToPath(new URL('fixtures/report/', import.meta.url));
const file = join(root, 'coffee.test.ts');

export const context: BuildContext = {
  root,
  project: 'coffee',
  timestamp: '2026-11-28T00:00:00.000Z',
  tools: [],
  commitSha: null,
  title: null,
  reportUrl: null,
  internalPaths: [],
};

export function literal(value: string): CapturedPart {
  return { kind: 'literal', value };
}

export function hole(
  rendered: string,
  expression: string | null,
  extra: {
    rowRendered?: string | null;
    phrases?: { true: string; false: string };
    literal?: boolean;
  } = {},
): CapturedPart {
  return {
    kind: 'value',
    rendered,
    expression,
    literal: extra.literal ?? false,
    phrases: extra.phrases ?? null,
    rowRendered: extra.rowRendered ?? null,
  };
}

export function step(
  phase: Phase,
  parts: CapturedPart[],
  extra: { attachments?: CapturedAttachment[]; children?: CapturedStep[] } = {},
): CapturedStep {
  return {
    phase,
    narration: { parts, holes: parts.some((p) => p.kind !== 'literal') },
    children: extra.children ?? [],
    attachments: extra.attachments ?? [],
  };
}

export function plain(phase: Phase, text: string): CapturedStep {
  return {
    phase,
    narration: { parts: [literal(text)], holes: false },
    children: [],
    attachments: [],
  };
}

export interface CaseSpec {
  cells: Record<string, string | boolean>;
  steps?: CapturedStep[];
  status?: Status;
  customId?: string | null;
  unread?: string[];
  reason?: string | null;
}

/** One test.for's cases, under one scenario ID and declared title. */
export function cases(title: string, specs: CaseSpec[], scenarioId = 'pay'): ScenarioResult[] {
  return specs.map((spec, index) => ({
    testId: `${scenarioId}-${String(index)}`,
    file,
    describes: [],
    title: title.replace(/\$(\w+)/g, (_, key: string) => String(spec.cells[key] ?? `$${key}`)),
    meta: {
      scenarioId,
      tags: [],
      groupCases: true,
      title,
      site: { file, line: 3, column: 1 },
      rowKeys: Object.keys(spec.cells),
    },
    row: { cells: spec.cells, customId: spec.customId ?? null, index },
    status: spec.status ?? 'passed',
    reason: spec.reason ?? null,
    error:
      spec.status === 'failed'
        ? { name: 'Error', message: 'boom', frames: [], diff: null, cause: null }
        : null,
    further: [],
    durationMs: 10,
    recorded:
      spec.status === 'skipped'
        ? null
        : { steps: spec.steps ?? [], warnings: [], unread: spec.unread ?? [] },
  }));
}
