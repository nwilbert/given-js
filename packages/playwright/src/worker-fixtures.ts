// A worker-scoped fixture is set up once per worker, inside the first test that uses it, and its
// given steps are recorded there alone. pytest-given grafts a wider-scoped fixture's steps into every
// test that uses it, and so does the reporter, with what each test uses read from the source.
import {
  type CapturedStep,
  type FixtureDefinition,
  readFixtures,
  readUses,
  relPath,
  type ScenarioResult,
  stepTitle,
  type UsesRead,
} from '@given-js/core';
import type { Location, TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import { type Recording, recordingOf, stepKey } from './recording.ts';

/** A scenario's case, the test it is and the attempt it reports. */
export interface ReportedCase {
  test: TestCase;
  scenario: ScenarioResult;
  result: TestResult | undefined;
}

/**
 * The scenarios' results, each worker fixture's steps first in every case that uses it, as the first
 * case in report order recorded them. Warns of what it could not read where a scenario needed it.
 */
export function withWorkerFixtures(
  reported: ReportedCase[],
  tests: TestCase[],
  root: string,
  warn: (message: string) => void,
): ScenarioResult[] {
  const graph = new FixtureGraph(
    tests.flatMap((test) => test.results),
    root,
  );
  const cases = reported.map((each) => ({ ...each, ...graph.caseOf(each) }));
  const narrated = new Map<string, CapturedStep[]>();
  for (const { setups } of cases) {
    for (const [name, steps] of setups) {
      if (graph.isWorker(name) && steps.length > 0 && !narrated.has(name))
        narrated.set(name, steps);
    }
  }
  if (narrated.size > 0)
    for (const message of new Set(cases.flatMap(({ unread }) => unread))) warn(message);
  return cases.map(({ scenario, uses, setups }) => {
    const workers = uses.filter((name) => graph.isWorker(name));
    const own = new Set(workers.flatMap((name) => setups.get(name) ?? []));
    const grafted = workers.flatMap((name) => narrated.get(name) ?? []);
    const { recorded } = scenario;
    if (!recorded || (own.size === 0 && grafted.length === 0)) return scenario;
    const steps = [...grafted, ...recorded.steps.filter((step) => !own.has(step))];
    return { ...scenario, recorded: { ...recorded, steps } };
  });
}

interface UsedFixtures {
  /** The fixtures the case uses, each after its dependencies, as a fresh worker sets them up. */
  uses: string[];
  /** The given steps the case recorded in each fixture it set up. */
  setups: Map<string, CapturedStep[]>;
  /** What could not be read, as a warning says it. */
  unread: string[];
}

interface Defined {
  definition: FixtureDefinition;
  place: string;
}

/** Every fixture definition the step trees of a run point at, joined by name. */
class FixtureGraph {
  private readonly root: string;
  private readonly literals = new Map<string, Defined[] | { unread: string }>();
  private readonly byName = new Map<string, Defined[]>();

  constructor(results: TestResult[], root: string) {
    this.root = root;
    for (const result of results) for (const step of result.steps) this.read(step);
  }

  isWorker(name: string): boolean {
    return this.definitionsOf(name).some(
      ({ definition }) => definition.options?.scope === 'worker',
    );
  }

  caseOf({ test, result }: ReportedCase): UsedFixtures {
    if (!result) return { uses: [], setups: new Map(), unread: [] };
    const unread: string[] = [];
    const setups = setupsIn(result, (step) => this.nameOf(step, unread));
    const shown = [...setups.keys()].filter((name) => this.byName.has(name));
    const phases = result.steps.filter((step) => step.category === 'hook');
    const hooks = phases.flatMap((phase) => phase.steps.filter((step) => step.category === 'hook'));
    const callees = hooks.map((hook) => this.usesAt(hook.location, 'hook', unread));
    const of = (callee: string) =>
      callees.flatMap((read) => (read.callee === callee ? read.uses : []));
    const before = phases.find((phase) => phase.title === BEFORE_HOOKS);
    const passed = before && !before.steps.some((step) => step.category === 'hook' && step.error);
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (name: string): void => {
      if (seen.has(name)) return;
      seen.add(name);
      for (const { definition, place } of this.definitionsOf(name)) {
        if ('unread' in definition.uses) {
          unread.push(usesUnread(`"${name}" at ${place}`, definition.uses.unread));
        } else {
          for (const dependency of definition.uses.uses) if (dependency !== name) visit(dependency);
        }
      }
      // After its dependencies, as Playwright sets them up.
      order.push(name);
    };
    const automatic = shown.filter((name) =>
      this.definitionsOf(name).some(({ definition }) => definition.options?.auto),
    );
    const fn = passed ? this.usesAt(test.location, 'test', unread).uses : [];
    for (const name of [...automatic, ...of('beforeEach'), ...fn, ...of('afterEach'), ...shown]) {
      visit(name);
    }
    return { uses: order, setups, unread };
  }

  private definitionsOf(name: string): Defined[] {
    return this.byName.get(name) ?? [];
  }

  /** What the function of the test or hook at `location` destructures, and which call takes it. */
  private usesAt(
    location: Location | undefined,
    what: string,
    unread: string[],
  ): { callee: string | null; uses: string[] } {
    if (!location) return { callee: null, uses: [] };
    const read = readUses(location);
    const callee = 'unread' in read ? null : read.callee;
    const uses: UsesRead = 'unread' in read ? read : read.uses;
    if (!('unread' in uses)) return { callee, uses: uses.uses };
    // Whatever a beforeAll or afterAll uses, no case does.
    if (callee !== null && ONCE.has(callee)) return { callee, uses: [] };
    unread.push(usesUnread(`the ${what} at ${this.placeOf(location)}`, uses.unread));
    return { callee, uses: [] };
  }

  /** The fixture a step of Playwright's tree sets up, by its title among those defined where it points. */
  private nameOf(step: TestStep, unread: string[]): string | null {
    const { location } = step;
    // Playwright's own fixtures show no place.
    const literal = location && this.literals.get(placeKey(location));
    if (!literal) return null;
    const place = this.placeOf(location);
    if ('unread' in literal) {
      unread.push(definitionUnread(`the fixtures at ${place}`, literal.unread));
      return null;
    }
    // Playwright quotes the title as JSON does.
    const found = literal.find(
      ({ definition }) => step.title === `Fixture ${JSON.stringify(this.titleOf(definition))}`,
    );
    if (!found) unread.push(definitionUnread(`${step.title} at ${place}`, NO_NAME));
    return found?.definition.name ?? null;
  }

  /** The title a definition shows: its own, or without options the one of the definition it overrides. */
  private titleOf({ name, options }: FixtureDefinition): string {
    if (options) return options.title ?? name;
    const inherited = this.definitionsOf(name).find(({ definition }) => definition.options?.title);
    return inherited?.definition.options?.title ?? name;
  }

  private read(step: TestStep): void {
    const { location } = step;
    if (step.category === 'fixture' && location && !this.literals.has(placeKey(location))) {
      const read = readFixtures(location);
      const place = this.placeOf(location);
      const defined =
        'unread' in read ? read : read.fixtures.map((definition) => ({ definition, place }));
      this.literals.set(placeKey(location), defined);
      if (!('unread' in defined)) {
        for (const each of defined) {
          this.byName.set(each.definition.name, [
            ...this.definitionsOf(each.definition.name),
            each,
          ]);
        }
      }
    }
    for (const inner of step.steps) this.read(inner);
  }

  private placeOf(location: Location): string {
    return `${relPath(this.root, location.file)}:${String(location.line)}`;
  }
}

const BEFORE_HOOKS = 'Before Hooks';

const ONCE = new Set(['beforeAll', 'afterAll']);

const NO_NAME = 'it is defined by a computed name or a spread';

function usesUnread(subject: string, reason: string): string {
  return `could not read which fixtures ${subject} uses (${reason}), so the steps of a worker fixture it uses stay in the test that set it up.`;
}

function definitionUnread(subject: string, reason: string): string {
  return `could not read ${subject} (${reason}), so the steps of a worker fixture it uses stay in the test that set it up.`;
}

function placeKey({ file, line, column }: Location): string {
  return JSON.stringify([file, line, column]);
}

/**
 * The fixtures a test set up before its body, each with the given steps it recorded, by name, or by
 * the step's title where the name cannot be read.
 */
function setupsIn(
  result: TestResult,
  nameOf: (step: TestStep) => string | null,
): Map<string, CapturedStep[]> {
  const setups = new Map<string, CapturedStep[]>();
  const recording = recordingOf(result);
  // The steps of hooks come first, in the order Playwright's step tree lists them.
  const recorded = [...(recording?.recorded?.steps ?? [])];
  const mirrored = recording?.mirrored ?? {};
  const visit = (step: TestStep, around: string | null): void => {
    const fixture = step.category === 'fixture' ? (nameOf(step) ?? `\0${step.title}`) : around;
    const steps = fixture === null ? [] : (setups.get(fixture) ?? []);
    if (fixture !== null) setups.set(fixture, steps);
    const [next] = recorded;
    // Found as the hook refusals find it; the steps inside it are its own, a helper's.
    if (next && isMirrored(step, next, mirrored)) {
      steps.push(next);
      recorded.shift();
      return;
    }
    for (const inner of step.steps) visit(inner, fixture);
  };
  for (const step of result.steps) if (step.title === BEFORE_HOOKS) visit(step, null);
  return setups;
}

/** Whether `step` of Playwright's tree is the mirror of the recorded step `next`. */
function isMirrored(step: TestStep, next: CapturedStep, mirrored: Recording['mirrored']): boolean {
  const title = stepTitle(next.phase, next.narration);
  if (step.title !== title) return false;
  // A step whose call site could not be captured was mirrored without a location.
  return !step.location || mirrored[stepKey(title, step.location)] === next.phase;
}
