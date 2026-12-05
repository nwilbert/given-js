import type { CapturedCase, CapturedStep, CaseRow, ScenarioMeta } from '../capture.ts';
import { toAttachment } from '../grouping/attachments.ts';
import { narrationOf } from '../grouping/templatize.ts';
import { parseShownTitle } from '../grouping/title.ts';
import { printValue } from '../printer.ts';
import {
  REPORT_SCHEMA_URL,
  type Glossary,
  type Narration,
  type NarrationPart,
  type Report,
  type Scenario,
  type Status,
  type Step,
  type Tool,
} from '../schema.ts';
import { type CaseInput, type GroupedScenario, groupScenarios } from '../grouping/group.ts';
import { type ErrorContext, type RunnerError, toErrorInfo } from './errors.ts';
import { forgetPaths, joinName, relPath, slugName, slugParents, suiteOf } from './identity.ts';
import { type SlugParts, uniqueSlugs } from './slugs.ts';
import { type TermResolver, termResolver } from './terms.ts';

/** What an adapter hands Core for each scenario test, after the run. */
export interface ScenarioResult {
  /** Absolute path of the test file. */
  file: string;
  /** Enclosing describe titles, outermost first. */
  describes: string[];
  /** The title as the runner formatted it. */
  title: string;
  meta: ScenarioMeta;
  row: CaseRow | null;
  status: Status;
  reason: string | null;
  error: RunnerError | null;
  further: RunnerError[];
  durationMs: number;
  recorded: CapturedCase | null;
}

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
  /** The glossary term refs resolve against, and the report carries. */
  glossary?: Glossary | null;
}

export function buildReport(
  results: ScenarioResult[],
  context: BuildContext,
): { report: Report; warnings: string[] } {
  forgetPaths();
  const warnings: string[] = [];
  const ordinals = declaredOrdinals(results, context.root, warnings);
  const caseIds = uniqueCaseIds(results);
  const errors: ErrorContext = { ...context, sources: new Map() };
  const inputs = results.map((result, i) =>
    caseInput(result, ordinals[i] ?? 1, caseIds[i] ?? null, errors),
  );
  const resolveTerm = termResolver(context.glossary ?? null);
  const scenarios: Scenario[] = [];
  const parts = new Map<Scenario, SlugParts>();
  for (const entry of groupScenarios(inputs, warnings, resolveTerm)) {
    const grouped = 'kind' in entry;
    const scenario = grouped
      ? fromGroup(entry, context, resolveTerm)
      : toScenario(entry, context, resolveTerm);
    scenarios.push(scenario);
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
  };
}

/** Each result's ordinal among the scenarios declaring the same `id`: 1 for the first. */
function declaredOrdinals(results: ScenarioResult[], root: string, warnings: string[]): number[] {
  const owners = new Map<string, string[]>();
  return results.map((result) => {
    const title = result.meta.title ?? result.title;
    const id = joinName(relPath(root, result.file), result.describes, title);
    const ids = owners.get(id) ?? [];
    if (!ids.includes(result.meta.scenarioId)) {
      ids.push(result.meta.scenarioId);
      owners.set(id, ids);
      if (ids.length > 1) {
        warnings.push(
          `Given.js: "${id}" is declared ${String(ids.length)} times in one block; the later one reports as "${numbered(title, ids.length)}".`,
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
    const base = result.row.customId ?? Object.values(result.row.cells).map(printValue).join(', ');
    const key = `${result.file}\0${result.meta.scenarioId}`;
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
  context: ErrorContext,
): CaseInput {
  const relpath = relPath(context.root, result.file);
  const title = numbered(result.meta.title ?? result.title, ordinal);
  const shown = caseId === null ? title : numbered(result.title, ordinal);
  const site = result.meta.site;
  const source = site ? { relpath: relPath(context.root, site.file), line: site.line } : null;
  return {
    result,
    relpath,
    id: joinName(relpath, result.describes, title),
    title,
    shown,
    case:
      caseId === null
        ? null
        : { id: caseId, node_id: `${joinName(relpath, result.describes, shown)} [${caseId}]` },
    error: result.error ? toErrorInfo(result.error, result.further, context) : null,
    source,
    at: source ? ` (${source.relpath}:${String(source.line)})` : '',
  };
}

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
    narration: shownTitle(input, resolveTerm),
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
    name: slugName(input.relpath, input.title),
    tail: scenario.case_identity ? `[${scenario.case_identity.id}]` : '',
    parents: slugParents(input.relpath),
    fallback: scenario.case_identity?.node_id ?? scenario.id,
  };
}

/** A plain or per-case scenario's title: its term tokens resolved, a phrase token read. */
function shownTitle(input: CaseInput, resolveTerm: TermResolver): Narration {
  const parts = parseShownTitle(input.shown, input.result.row?.cells ?? null).map(
    (part): NarrationPart =>
      part.kind === 'term' ? resolveTerm(part.name, part.display, input.id) : { value: part.value },
  );
  return narrationOf(parts);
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
