import type {
  CapturedCase,
  CapturedNarration,
  CapturedStep,
  CaseRow,
  ScenarioMeta,
} from '../capture.ts';
import { printValue } from '../printer.ts';
import {
  REPORT_SCHEMA_URL,
  type NarrationPart,
  type Report,
  type Scenario,
  type Status,
  type Step,
  type Tool,
} from '../schema.ts';
import { type CaseInput, type GroupedScenario, groupScenarios } from '../grouping/group.ts';
import { type RunnerError, toErrorInfo } from './errors.ts';
import { joinName, relPath, slugName, slugParents, suiteOf } from './identity.ts';
import { type SlugParts, uniqueSlugs } from './slugs.ts';

/** What an adapter hands Core for each scenario test, after the run. */
export interface ScenarioResult {
  /** The runner's own ID. */
  testId: string;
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
}

export function buildReport(
  results: ScenarioResult[],
  context: BuildContext,
): { report: Report; warnings: string[] } {
  const warnings: string[] = [];
  const titles = declaredTitles(results, context.root, warnings);
  const caseIds = uniqueCaseIds(results);
  const inputs = results.map((result, i) =>
    caseInput(result, titles[i] ?? result.title, caseIds[i] ?? null, context),
  );
  const entries = groupScenarios(inputs, warnings);
  const scenarios = entries.map((entry) =>
    'kind' in entry ? fromGroup(entry, context) : toScenario(entry, context),
  );
  const slugs = uniqueSlugs(
    new Map(
      scenarios.map((s, i) => {
        const entry = entries[i];
        const input = entry && 'kind' in entry ? entry.anchor : entry;
        return [i, slugParts(s, input?.result.file ?? '', input?.title ?? '', context)];
      }),
    ),
  );
  scenarios.forEach((s, i) => (s.slug = slugs.get(i) ?? s.slug));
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
      glossary: null,
      stories: [],
    },
    warnings,
  };
}

/** Each result's title as declared, with ` (n)` on a later scenario declaring the same `id`. */
function declaredTitles(results: ScenarioResult[], root: string, warnings: string[]): string[] {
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
          `Given.js: "${id}" is declared ${String(ids.length)} times in one block; the later one reports as "${title} (${String(ids.length)})".`,
        );
      }
    }
    const n = ids.indexOf(result.meta.scenarioId) + 1;
    return n > 1 ? `${title} (${String(n)})` : title;
  });
}

/** Case IDs, unique within each scenario, with ` (n)` on repeats. */
function uniqueCaseIds(results: ScenarioResult[]): (string | null)[] {
  const seen = new Map<string, Map<string, number>>();
  return results.map((result) => {
    if (!result.row) return null;
    const base = result.row.customId ?? Object.values(result.row.cells).map(printValue).join(', ');
    const counts = seen.get(result.meta.scenarioId) ?? new Map<string, number>();
    seen.set(result.meta.scenarioId, counts);
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);
    return n > 1 ? `${base} (${String(n)})` : base;
  });
}

function caseInput(
  result: ScenarioResult,
  title: string,
  caseId: string | null,
  context: BuildContext,
): CaseInput {
  const relpath = relPath(context.root, result.file);
  const shown = caseId === null ? title : suffixed(result.title, title, result.meta.title);
  const site = result.meta.site;
  return {
    result,
    id: joinName(relpath, result.describes, title),
    title,
    shown,
    caseId,
    nodeId: caseId === null ? null : `${joinName(relpath, result.describes, shown)} [${caseId}]`,
    error: result.error ? toErrorInfo(result.error, result.further, context) : null,
    at: site ? ` (${relPath(context.root, site.file)}:${String(site.line)})` : '',
  };
}

function fromGroup(group: GroupedScenario, context: BuildContext): Scenario {
  return {
    ...toScenario(group.anchor, context),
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

function toScenario(input: CaseInput, context: BuildContext): Scenario {
  const { result, caseId, nodeId } = input;
  const relpath = relPath(context.root, result.file);
  return {
    id: input.id,
    narration: { text: input.shown, parts: [] },
    suite: suiteOf(relpath, result.describes),
    case_identity: caseId === null || nodeId === null ? null : { id: caseId, node_id: nodeId },
    slug: '',
    tags: result.meta.tags,
    status: result.status,
    duration_ms: Math.round(result.durationMs),
    steps: (result.recorded?.steps ?? []).map(toStep),
    parameters: null,
    error: input.error,
    reason: result.reason,
    source: result.meta.site
      ? { relpath: relPath(context.root, result.meta.site.file), line: result.meta.site.line }
      : null,
    story_ids: [],
    pins: null,
  };
}

/** A case's formatted title, carrying the ` (n)` its declared title got. */
function suffixed(formatted: string, title: string, declared: string | null): string {
  const base = declared ?? formatted;
  return title.startsWith(base) && title !== base
    ? formatted + title.slice(base.length)
    : formatted;
}

function slugParts(
  scenario: Scenario,
  file: string,
  title: string,
  context: BuildContext,
): SlugParts {
  const relpath = relPath(context.root, file);
  return {
    name: slugName(relpath, title),
    tail: scenario.case_identity ? `[${scenario.case_identity.id}]` : '',
    parents: slugParents(relpath),
    fallback: scenario.case_identity?.node_id ?? scenario.id,
  };
}

function toStep(step: CapturedStep): Step {
  return {
    phase: step.phase,
    narration: { text: narrationText(step.narration), parts: narrationParts(step.narration) },
    children: step.children.map(toStep),
    attachments: step.attachments.map((a) => ({
      label: a.label,
      content: a.content,
      content_type: a.contentType,
    })),
    pins: null,
    fixture_name: null,
  };
}

function narrationText(narration: CapturedNarration): string {
  return narration.parts.map((p) => (p.kind === 'literal' ? p.value : p.rendered)).join('');
}

function narrationParts(narration: CapturedNarration): NarrationPart[] {
  if (!narration.holes) return [];
  return narration.parts.map((p) =>
    p.kind === 'literal' ? { value: p.value } : { rendered: p.rendered },
  );
}
