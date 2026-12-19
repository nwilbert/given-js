import { type CapturedStep, piecesText, scenarioKey, type ScenarioResult } from '../capture.ts';
import { type TermResolver, termResolver } from '../glossary/terms.ts';
import { toAttachment } from '../grouping/attachments.ts';
import { narrationOf, templatizeTitle } from '../grouping/templatize.ts';
import { declaredTitle, withSharedColumns } from '../grouping/rows.ts';
import { parseShownTitle } from '../grouping/title.ts';
import { invariant } from '../errors.ts';
import type { StepSources } from '../lint/catalog.ts';
import { forgetPaths, relPath } from '../paths.ts';
import {
  REPORT_SCHEMA_URL,
  type Glossary,
  type Narration,
  type NarrationPart,
  type Report,
  type Scenario,
  type SourceLocation,
  type Status,
  type Step,
  type Tool,
} from '../schema.ts';
import { type CaseInput, type GroupedScenario, groupScenarios } from '../grouping/group.ts';
import { sourceLocation } from '../source/call-site.ts';
import { type ErrorContext, toErrorInfo } from './errors.ts';
import { joinName, slugName, slugParents, suiteOf } from './identity.ts';
import { type SlugParts, uniqueSlugs } from './slugs.ts';

export interface BuildContext {
  root: string;
  project: string;
  timestamp: string;
  tools: Tool[];
  commitSha: string | null;
  title: string | null;
  reportUrl: string | null;
  /** Directories whose frames count as internal, such as the adapter's own. */
  internalPaths: string[];
  /** What the runner joins a test's full name with. */
  separator: string;
  /**
   * Whether the runner prints Given.js's `{name:a|b}` as written, as Vitest does, for the report to
   * word by each case's Boolean. A template literal's title words it itself.
   */
  phraseTokens: boolean;
  /** The glossary term refs resolve against, and the report carries. */
  glossary?: Glossary | null;
}

export function buildReport(
  reported: ScenarioResult[],
  context: BuildContext,
): { report: Report; warnings: string[]; sources: StepSources } {
  forgetPaths();
  const warnings: string[] = [];
  const results = withSharedColumns(reported);
  const { separator } = context;
  const ordinals = declaredOrdinals(results, context.root, separator, warnings);
  const caseIds = uniqueCaseIds(results);
  const errors: ErrorContext = { ...context, sources: new Map() };
  const inputs = results.map((result, i) =>
    caseInput(result, ordinals[i] ?? 1, caseIds[i] ?? null, separator, errors),
  );
  const resolveTerm = termResolver(context.glossary ?? null);
  const scenarios: Scenario[] = [];
  const parts = new Map<Scenario, SlugParts>();
  const sources = new Map<Step, SourceLocation>();
  for (const entry of groupScenarios(inputs, warnings, resolveTerm)) {
    const grouped = 'kind' in entry;
    const scenario = grouped
      ? fromGroup(entry, context, resolveTerm)
      : toScenario(entry, context, resolveTerm);
    scenarios.push(scenario);
    const recorded = grouped ? entry.recorded : (entry.result.recorded?.steps ?? []);
    noteSources(scenario.steps, recorded, context.root, sources);
    parts.set(scenario, slugParts(scenario, grouped ? entry.anchor : entry));
  }
  for (const [scenario, slug] of uniqueSlugs(parts)) scenario.slug = slug;
  return {
    report: {
      $schema: REPORT_SCHEMA_URL,
      metadata: {
        project: context.project,
        timestamp: context.timestamp,
        tools: context.tools,
        commit_sha: context.commitSha,
        title: context.title,
        report_url: context.reportUrl,
        kind: 'report',
        schema_version: 1,
      },
      scenarios,
      glossary: context.glossary ?? null,
      stories: [],
    },
    warnings,
    sources,
  };
}

/** Each report step's call site, from the captured step it was built from, one for one. */
function noteSources(
  steps: Step[],
  recorded: CapturedStep[],
  root: string,
  sources: Map<Step, SourceLocation>,
): void {
  steps.forEach((step, i) => {
    const captured = recorded[i];
    invariant(captured, 'a report step was built from a captured one');
    const location = sourceLocation(root, captured.site ?? null);
    if (location) sources.set(step, location);
    noteSources(step.children, captured.children, root, sources);
  });
}

/** Each result's ordinal among the scenarios declaring the same `id`: 1 for the first. */
function declaredOrdinals(
  results: ScenarioResult[],
  root: string,
  separator: string,
  warnings: string[],
): number[] {
  const owners = new Map<string, string[]>();
  return results.map((result) => {
    const title = piecesText(declaredTitle(result));
    const id = joinName(relPath(root, result.file), result.describes, title, separator);
    const ids = owners.get(id) ?? [];
    if (!ids.includes(result.meta.scenarioId)) {
      ids.push(result.meta.scenarioId);
      owners.set(id, ids);
      if (ids.length > 1) {
        warnings.push(
          `"${id}" is declared ${String(ids.length)} times in one block; the later one reports as "${numbered(title, ids.length)}".`,
        );
      }
    }
    return ids.indexOf(result.meta.scenarioId) + 1;
  });
}

/** Case IDs, unique within each scenario, with ` (n)` on repeats. */
function uniqueCaseIds(results: ScenarioResult[]): (string | null)[] {
  const seen = new Map<string, Map<string, number>>();
  return results.map((result) => {
    if (!result.row) return null;
    const base = result.row.customId ?? Object.values(result.row.cells).map(String).join(', ');
    const key = scenarioKey(result);
    const counts = seen.get(key) ?? new Map<string, number>();
    seen.set(key, counts);
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);
    return numbered(base, n);
  });
}

function numbered(text: string, n: number): string {
  return n > 1 ? `${text} (${String(n)})` : text;
}

function caseInput(
  result: ScenarioResult,
  ordinal: number,
  caseId: string | null,
  separator: string,
  context: ErrorContext,
): CaseInput {
  const relpath = relPath(context.root, result.file);
  const title = [...declaredTitle(result), { literal: numbered('', ordinal) }];
  const declared = piecesText(title);
  const shown = caseId === null ? declared : numbered(result.title, ordinal);
  const source = sourceLocation(context.root, result.meta.site);
  const name = joinName(relpath, result.describes, shown, separator);
  const [error, ...further] = FAILURES.includes(result.status) ? result.errors : [];
  const project = result.project ? `${result.project}${separator}` : '';
  return {
    result,
    relpath,
    id: joinName(relpath, result.describes, declared, separator),
    title,
    shown,
    case: caseId === null ? null : { id: caseId, node_id: `${project}${name} [${caseId}]` },
    error: error ? toErrorInfo(error, further, context) : null,
    source,
    at: source ? ` (${source.relpath}:${String(source.line)})` : '',
  };
}

const FAILURES: Status[] = ['failed', 'error'];

function fromGroup(
  group: GroupedScenario,
  context: BuildContext,
  resolveTerm: TermResolver,
): Scenario {
  return {
    ...toScenario(group.anchor, context, resolveTerm),
    narration: group.narration,
    case_identity: null,
    status: group.status,
    duration_ms: Math.round(group.durationMs),
    steps: group.steps,
    parameters: group.table,
    error: null,
    reason: null,
  };
}

function toScenario(input: CaseInput, context: BuildContext, resolveTerm: TermResolver): Scenario {
  const { result } = input;
  return {
    id: input.id,
    narration: shownTitle(input, context, resolveTerm),
    suite: suiteOf(input.relpath, result.describes),
    case_identity: input.case,
    slug: '',
    tags: result.meta.tags,
    status: result.status,
    duration_ms: Math.round(result.durationMs),
    steps: (result.recorded?.steps ?? []).map((step) => toStep(step, resolveTerm, input.id)),
    parameters: null,
    error: input.error,
    reason: result.reason,
    source: input.source,
    story_ids: [],
    pins: null,
  };
}

function slugParts(scenario: Scenario, input: CaseInput): SlugParts {
  return {
    name: slugName(input.relpath, piecesText(input.title)),
    tail: scenario.case_identity ? `[${scenario.case_identity.id}]` : '',
    parents: slugParents(input.relpath),
    fallback: scenario.case_identity?.node_id ?? scenario.id,
  };
}

/** A plain or per-case scenario's title: its term tokens resolved, a phrase token read. */
function shownTitle(input: CaseInput, context: BuildContext, resolveTerm: TermResolver): Narration {
  const cells = context.phraseTokens ? (input.result.row?.cells ?? null) : null;
  return templatizeTitle(parseShownTitle(input.shown, cells), resolveTerm, input.id);
}

function toStep(step: CapturedStep, resolveTerm: TermResolver, where: string): Step {
  return {
    phase: step.phase,
    narration: narrationOf(
      step.narration.parts.map((p): NarrationPart =>
        p.kind === 'term'
          ? resolveTerm(p.name, p.display, where)
          : p.kind === 'literal'
            ? { value: p.value }
            : { rendered: p.rendered },
      ),
    ),
    children: step.children.map((child) => toStep(child, resolveTerm, where)),
    attachments: step.attachments.map(toAttachment),
    pins: null,
    fixture_name: null,
  };
}
