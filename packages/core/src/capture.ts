// What an adapter hands Core: what a worker records and hands its reporter through the runner's
// task metadata, and each scenario test's result after the run. The recording must stay
// JSON-serializable and never leaves the run, so it carries no version.
import type { ImageName } from './images.ts';
import type { ContentType, Phase, Phrases, Status } from './schema.ts';
import { capitalized } from './strings.ts';

export type CapturedPart =
  | { kind: 'literal'; value: string }
  | {
      kind: 'value';
      rendered: string;
      expression: string | null;
      literal: boolean;
      phrases: Phrases | null;
      /** The row's value under `expression`, rendered the way this substitution renders it. */
      rowRendered: string | null;
    }
  | {
      kind: 'term';
      /** The term's name as the handle names it. */
      name: string;
      display: string;
      expression: string | null;
    };

export type CapturedValue = Extract<CapturedPart, { kind: 'value' }>;
export type CapturedTerm = Extract<CapturedPart, { kind: 'term' }>;

/** How a part reads in the step's text. */
export function partText(part: CapturedPart): string {
  return part.kind === 'literal'
    ? part.value
    : part.kind === 'value'
      ? part.rendered
      : part.display;
}

/** What a substitution's source says it is, beside its text; `path` is a Vitest title's `$a.b`. */
export type SubstitutionShape =
  | { kind: 'name' | 'expression' | 'fmt' | 'literal' | 'path'; text: string }
  | { kind: 'phrase'; name: string; whenTrue: string; whenFalse: string };

/** The row key a substitution may name: a bare name, or the condition of two phrases. */
export function rowKeyOf(shape: SubstitutionShape): string | null {
  return shape.kind === 'phrase' ? shape.name : shape.kind === 'name' ? shape.text : null;
}

/** A term handle as it read when it became text. */
export interface TermReading {
  /** The term's name as the handle names it. */
  name: string;
  display: string;
}

/** A reading, and where the handle became text. */
export interface LoggedReading extends TermReading {
  site: CallSite | null;
}

/** A piece of a title as its template literal declares it, a substitution as written. */
export type TitlePiece =
  | { literal: string }
  | { substitution: string; shape: SubstitutionShape }
  | { substitution: string; term: TermReading };

/** The pieces as the source writes them, a term ref as it reads: a title, or a step's text. */
export function piecesText(
  pieces: readonly (
    { literal: string } | { substitution: string } | { substitution: string; term: TermReading }
  )[],
): string {
  return pieces
    .map((p) => ('literal' in p ? p.literal : 'term' in p ? p.term.display : p.substitution))
    .join('');
}

export interface CapturedNarration {
  /** Only literals for a plain string or a template without substitutions. */
  parts: CapturedPart[];
}

export function narrationText(narration: CapturedNarration): string {
  return narration.parts.map(partText).join('');
}

export function hasSubstitutions(narration: CapturedNarration): boolean {
  return narration.parts.some((part) => part.kind !== 'literal');
}

/** The tag that narrates a phase: `When` for `when`. */
export function tagOf(phase: Phase): string {
  return capitalized(phase);
}

/** A step as the runner's own step tree shows it. */
export function stepTitle(phase: Phase, narration: CapturedNarration): string {
  return `${tagOf(phase)} ${narrationText(narration)}`;
}

/** Text or JSON, or an image by its hash: the adapter carries its bytes beside the recording. */
export type CapturedAttachment =
  { label: string; content: string; contentType: ContentType } | ({ label: string } & ImageName);

export interface CapturedStep {
  phase: Phase;
  narration: CapturedNarration;
  attachments: CapturedAttachment[];
  /** Where the step was written, kept only while the narration lint is on; never in the report. */
  site?: CallSite;
}

export interface CapturedCase {
  steps: CapturedStep[];
  /** Call sites whose source could not be read, each with the reason. */
  unread: string[];
}

export interface ScenarioMeta {
  /** Unique within its test file only: each isolated worker counts from `scenario-0`. */
  scenarioId: string;
  tags: string[];
  groupCases: boolean;
  /** The title as declared in the source, its term refs resolved, when it could be read. */
  title: TitlePiece[] | null;
  /** The `scenario(…)` call. */
  site: CallSite | null;
}

/** A case's row, as the runner hands it to the reporter. */
export interface CaseRow {
  /** Each row value printed, a Boolean kept as one: the parameter table's cells. */
  cells: Record<string, string | boolean>;
  customId: string | null;
}

/** What an adapter hands Core for each scenario test, after the run. */
export interface ScenarioResult {
  /** Absolute path of the test file. */
  file: string;
  /** Enclosing describe titles, outermost first. */
  describes: string[];
  /** The title as the runner formatted it. */
  title: string;
  meta: ScenarioMeta;
  /**
   * The runner's project the test ran in, where it runs a test in several: it leads the case's node
   * ID, and is the first parameter of a scenario that ran in more than one. `''` is a project
   * without a name, which the parameter shows as {@link UNNAMED_PROJECT}.
   */
  project?: string;
  row: CaseRow | null;
  status: Status;
  reason: string | null;
  /** False where a hook or a fixture before the body failed or skipped the test, or it never began. */
  setupPassed: boolean;
  /** What the runner reports, the first error first; the report shows them for a failure alone. */
  errors: RunnerError[];
  durationMs: number;
  recorded: CapturedCase | null;
}

/** An error as a runner reports it, its frames innermost first and already source-mapped. */
export interface RunnerError {
  name: string;
  message: string;
  frames: { file: string; line: number; column: number; func: string }[];
  diff: string | null;
  cause: RunnerError | null;
}

/** Where a call is, as a stack frame names it: an absolute file, 1-based line and column. */
export interface CallSite {
  file: string;
  line: number;
  column: number;
}

/** How a message or a report names a runner's project that has no name. */
export const UNNAMED_PROJECT = '(unnamed)';

/** What tells one scenario(…) from another across the run: a scenarioId is unique per file only. */
export function scenarioKey(result: ScenarioResult): string {
  return `${result.file}\0${result.meta.scenarioId}`;
}
