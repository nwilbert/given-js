// Builders for grouping tests: hand-made test.for cases, as the runner would hand them over.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CapturedAttachment, CapturedPart, CapturedStep } from '../src/capture.ts';
import type { ScenarioResult } from '../src/capture.ts';
import type { BuildContext } from '../src/report/build.ts';
import type { ReportedRun } from '../src/report/publish.ts';
import type { Phase, Status } from '../src/schema.ts';
import { withPlaceholders } from '../src/title-tokens.ts';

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
  separator: ' > ',
  phraseTokens: true,
};

/** The Vitest run `results` come from, which hands over `images`. */
export function reportedRun(
  results: ScenarioResult[],
  images: ReportedRun['images'] = () => undefined,
): ReportedRun {
  return {
    root,
    testFiles: results.map((result) => result.file),
    runner: { name: 'vitest', version: '5.1.2' },
    recorder: { name: '@given-js/vitest', version: '0.0.0' },
    separator: ' > ',
    phraseTokens: true,
    internalPaths: [],
    images,
  };
}

export function literal(value: string): CapturedPart {
  return { kind: 'literal', value };
}

export function substitution(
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
    narration: { parts },
    children: extra.children ?? [],
    attachments: extra.attachments ?? [],
  };
}

export function plain(phase: Phase, text: string): CapturedStep {
  return step(phase, [literal(text)]);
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
  return specs.map((spec) => ({
    file,
    describes: [],
    title: title.replace(/\$(\w+)/g, (_, key: string) => String(spec.cells[key] ?? `$${key}`)),
    meta: {
      scenarioId,
      tags: [],
      groupCases: true,
      title: withPlaceholders([{ literal: title }]),
      site: { file, line: 3, column: 1 },
    },
    row: { cells: spec.cells, customId: spec.customId ?? null },
    status: spec.status ?? 'passed',
    reason: spec.reason ?? null,
    errors:
      spec.status === 'failed'
        ? [{ name: 'Error', message: 'boom', frames: [], diff: null, cause: null }]
        : [],
    durationMs: 10,
    recorded:
      spec.status === 'skipped' ? null : { steps: spec.steps ?? [], unread: spec.unread ?? [] },
  }));
}
