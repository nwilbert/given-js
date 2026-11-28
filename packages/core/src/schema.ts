// The report JSON, field for field as pytest-given's report-v1.schema.json, which stays the
// authority. Field names keep the schema's snake_case.

export const REPORT_SCHEMA_URL =
  'https://nwilbert.github.io/pytest-given/latest/schemas/report-v1.schema.json';

export type Status = 'passed' | 'failed' | 'error' | 'skipped' | 'xfailed';
export type Phase = 'given' | 'when' | 'then';
export type ContentType = 'text' | 'json';
export type ToolRole = 'language' | 'runtime' | 'runner' | 'recorder' | 'builder';
export type TermKind = 'actor' | 'object' | 'activity';
export type ColumnKind = 'param' | 'derived' | 'attachment';
export type ParamValue = string | boolean | null;

export interface Report {
  $schema: string;
  metadata: Metadata;
  scenarios: Scenario[];
  glossary: Glossary | null;
  stories: Story[];
}

export interface Metadata {
  project: string;
  timestamp: string;
  tools: Tool[];
  commit_sha: string | null;
  title: string | null;
  report_url: string | null;
  kind: 'report';
  schema_version: 1;
}

export interface Tool {
  role: ToolRole;
  name: string;
  version: string | null;
}

export interface Scenario {
  id: string;
  narration: Narration;
  suite: string[];
  case_identity: CaseIdentity | null;
  slug: string;
  tags: string[];
  status: Status;
  duration_ms: number;
  steps: Step[];
  parameters: ParameterTable | null;
  error: ErrorInfo | null;
  reason: string | null;
  source: SourceLocation | null;
  story_ids: string[];
  pins: Pin[] | null;
}

export interface CaseIdentity {
  id: string;
  node_id: string;
}

export interface Step {
  phase: Phase;
  narration: Narration;
  children: Step[];
  attachments: StepAttachment[];
  pins: Pin[] | null;
  fixture_name: string | null;
}

export interface Narration {
  text: string;
  parts: NarrationPart[];
}

export type NarrationPart =
  NarrationLiteral | NarrationValue | NarrationPlaceholder | NarrationTermRef;

export interface NarrationLiteral {
  value: string;
}

export interface NarrationValue {
  rendered: string;
}

export interface NarrationPlaceholder {
  name: string;
  column_id: string;
  literal: boolean;
  phrases: Phrases | null;
}

export interface Phrases {
  true: string;
  false: string;
}

export interface NarrationTermRef {
  term_id: string;
  display: string;
}

export type StepAttachment = Attachment | AttachmentRef;

export interface Attachment {
  label: string;
  content: string;
  content_type: ContentType;
}

export interface AttachmentRef {
  label: string;
  content_type: ContentType;
  column_id: string;
}

export interface ParameterTable {
  columns: ParameterColumn[];
  cases: ParameterCase[];
}

export interface ParameterColumn {
  id: string;
  name: string;
  kind: ColumnKind;
}

export interface ParameterCase {
  id: string;
  node_id: string;
  values: (ParamValue | Attachment)[];
  status: Status;
  error: ErrorInfo | null;
  custom_id: boolean;
  reason: string | null;
}

export interface ErrorInfo {
  message: string;
  frames: TracebackFrame[];
  error_tail: string | null;
  causes: ErrorCause[];
  further: ErrorInfo[];
}

export interface ErrorCause {
  frames: TracebackFrame[];
  error_tail: string | null;
  connector: string;
}

export interface TracebackFrame {
  path: string;
  line: number;
  func: string;
  code: string;
  is_internal: boolean;
}

export interface SourceLocation {
  relpath: string;
  line: number;
}

export interface Pin {
  story_id: string;
  sentence_id: number;
}

export interface Glossary {
  terms: GlossaryTerm[];
}

export interface GlossaryTerm {
  id: string;
  kind: TermKind | null;
  canonical: string;
  definition: Definition | null;
  source: SourceLocation | null;
  section: string | null;
  avoid: string[];
}

export interface Definition {
  text: string;
  parts: (NarrationLiteral | NarrationTermRef)[];
}

export interface Story {
  id: string;
  title: string;
  sentences: Sentence[];
  source: SourceLocation | null;
}

export interface Sentence {
  id: number;
  clauses: Clause[];
  name: string | null;
}

export interface Clause {
  parts: (NarrationLiteral | NarrationTermRef)[];
}
