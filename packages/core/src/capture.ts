// What a worker records and hands its reporter through the runner's task metadata. It must stay
// JSON-serializable and never leaves the run, so it carries no version.
import type { CallSite } from './source/call-site.ts';
import type { Phase, Phrases } from './schema.ts';

export type CapturedPart =
  | { kind: 'literal'; value: string }
  | {
      kind: 'value';
      rendered: string;
      expression: string | null;
      literal: boolean;
      phrases: Phrases | null;
      /** The row's value under `expression`, rendered the way this hole renders it. */
      rowRendered: string | null;
    };

export type CapturedValue = Extract<CapturedPart, { kind: 'value' }>;

export interface CapturedNarration {
  parts: CapturedPart[];
  /** False for a plain string or a template without holes. */
  holes: boolean;
}

export interface CapturedAttachment {
  label: string;
  content: string;
  contentType: 'text' | 'json';
}

export interface CapturedStep {
  phase: Phase;
  narration: CapturedNarration;
  children: CapturedStep[];
  attachments: CapturedAttachment[];
}

export interface CapturedCase {
  steps: CapturedStep[];
  warnings: string[];
  /** Call sites whose source could not be read, each with the reason. */
  unread: string[];
}

export interface ScenarioMeta {
  scenarioId: string;
  tags: string[];
  groupCases: boolean;
  /** The title as declared in the source, when it could be read. */
  title: string | null;
  /** The `scenario(…)` call. */
  site: CallSite | null;
  rowKeys: string[] | null;
}

/** A test.for case's row, as the runner hands it to the reporter. */
export interface CaseRow {
  /** Each row value printed, a Boolean kept as one: the parameter table's cells. */
  cells: Record<string, string | boolean>;
  customId: string | null;
  /** The case's position among its test.for's cases. */
  index: number;
}
