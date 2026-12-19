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
} from '@given-js/core/adapter';
import type { Location, TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import { BEFORE_HOOKS, type Recording, recordingOf, stepKey } from './recording.ts';

/** A scenario's case, the test it is and the attempt it reports. */
export interface ReportedCase {
  test: TestCase;
  scenario: ScenarioResult;
  result: TestResult | undefined;
}

/**
 * The scenarios' results, each worker fixture's steps first in every case that uses it, as the first
 * case in report order of its project and of the fixture's definition recorded them. Warns of what
 * it could not read where a scenario needed it.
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
  const cases = reported.map((each) => ({
    ...each,
    setups: setupsIn(each.result, (step) => graph.nameOf(step)),
  }));
  const narrated = new Map<string, CapturedStep[]>();
  for (const { test, setups } of cases) {
    for (const [name, { steps, definition }] of setups.fixtures) {
      const key = keyOf(projectOf(test), definition, name);
      if (graph.isWorker(name) && steps.length > 0 && !narrated.has(key)) narrated.set(key, steps);
    }
  }
  // Then no case reads otherwise, and no test or hook needs reading.
  if (narrated.size === 0) return reported.map(({ scenario }) => scenario);
  const definitions = workerDefinitions(tests, graph);
  const results = cases.map(({ test, scenario, result, setups }) => {
    const { recorded } = scenario;
    if (!recorded || !result) return scenario;
    const { fixtures, owners } = setups;
    const workers = graph.usedBy(test, result, fixtures).filter((name) => graph.isWorker(name));
    const moves = (step: CapturedStep) => workers.includes(owners.get(step) ?? '');
    const grafted = workers.flatMap((name) => {
      const project = projectOf(test);
      const definition =
        fixtures.get(name)?.definition ?? definitions.get(keyOf(project, result.workerIndex, name));
      return definition === undefined ? [] : (narrated.get(keyOf(project, definition, name)) ?? []);
    });
    if (![...owners.keys()].some(moves) && grafted.length === 0) return scenario;
    const steps = [...grafted, ...left(recorded.steps, moves)];
    return { ...scenario, recorded: { ...recorded, steps } };
  });
  for (const message of graph.unread) warn(message);
  return results;
}

/**
 * Where each worker set up each fixture. Playwright runs a test only in a worker whose worker
 * fixtures are those of the test's own definitions, so the test that set one up tells the others.
 */
function workerDefinitions(tests: TestCase[], graph: FixtureGraph): Map<string, string> {
  const definitions = new Map<string, string>();
  for (const test of tests) {
    for (const result of test.results) {
      const { fixtures } = setupsIn(result, (step) => graph.nameOf(step, false));
      for (const [name, { definition }] of fixtures) {
        definitions.set(keyOf(projectOf(test), result.workerIndex, name), definition);
      }
    }
  }
  return definitions;
}

/** The steps without those that `moves`, each moved one's other children in its place. */
function left(steps: CapturedStep[], moves: (step: CapturedStep) => boolean): CapturedStep[] {
  return steps.flatMap((step) =>
    moves(step) ? left(step.children, moves) : [{ ...step, children: left(step.children, moves) }],
  );
}

function projectOf(test: TestCase): string {
  return test.parent.project()?.name ?? '';
}

function keyOf(...parts: (string | number)[]): string {
  return JSON.stringify(parts);
}

interface Defined {
  definition: FixtureDefinition;
  place: string;
}

/** Every fixture definition the step trees of a run point at, joined by name. */
class FixtureGraph {
  /** What could not be read, as a warning says it. */
  readonly unread = new Set<string>();
  private readonly root: string;
  private readonly literals = new Map<string, Defined[] | { unread: string }>();
  private readonly byName = new Map<string, Defined[]>();
  private readonly workers = new Set<string>();
  private readonly automatic = new Set<string>();
  /** Each literal's fixtures by the title of their steps. */
  private readonly titles = new Map<string, Map<string, string>>();
  private readonly calls = new Map<string, ReturnType<typeof readUses>>();

  constructor(results: TestResult[], root: string) {
    this.root = root;
    for (const result of results) for (const phase of phasesOf(result)) this.read(phase);
    for (const [name, defined] of this.byName) {
      const options = defined.map(({ definition }) => definition.options);
      if (options.some((each) => each?.scope === 'worker')) this.workers.add(name);
      if (options.some((each) => each?.auto)) this.automatic.add(name);
    }
  }

  isWorker(name: string): boolean {
    return this.workers.has(name);
  }

  /**
   * The fixture a step of Playwright's tree sets up, by its title among those defined where it
   * points. Notes what it cannot read, unless `noting` is false.
   */
  nameOf(step: TestStep, noting = true): string | null {
    const { location } = step;
    // Playwright's own fixtures show no place.
    const literal = location && this.literals.get(placeKey(location));
    if (!literal) return null;
    const place = this.placeOf(location);
    if ('unread' in literal) {
      if (noting) this.unread.add(cannotRead(`the fixtures at ${place}`, literal.unread));
      return null;
    }
    const name = this.titlesOf(placeKey(location), literal).get(step.title);
    if (name === undefined && noting) {
      this.unread.add(cannotRead(`${step.title} at ${place}`, NO_NAME));
    }
    return name ?? null;
  }

  /** The fixtures a case uses, each after its dependencies, as a fresh worker sets them up. */
  usedBy(test: TestCase, result: TestResult, setups: Map<string, unknown>): string[] {
    const shown = [...setups.keys()];
    const hooks = phasesOf(result).flatMap((phase) =>
      phase.steps.flatMap((step) =>
        step.category === 'hook' && step.location ? [step.location] : [],
      ),
    );
    const hookUses = (callee: string) =>
      hooks.flatMap((location) =>
        this.callAt(location).callee === callee ? this.namesIn(location, 'hook') : [],
      );
    const before = result.steps.find((step) => step.title === BEFORE_HOOKS);
    // A hook or fixture that failed ends the setup, so the function's fixtures may not be set up.
    const passed = before?.steps.every((step) => !step.error);
    return this.ordered([
      ...shown.filter((name) => this.automatic.has(name)),
      ...hookUses('beforeEach'),
      ...(passed ? this.namesIn(test.location, 'test') : []),
      ...hookUses('afterEach'),
      ...shown,
    ]);
  }

  private ordered(names: string[]): string[] {
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (name: string): void => {
      if (seen.has(name)) return;
      seen.add(name);
      for (const { definition, place } of this.byName.get(name) ?? []) {
        if ('unread' in definition) {
          this.unread.add(cannotRead(`the fixture "${name}" at ${place}`, definition.unread));
        } else {
          for (const dependency of definition.uses) if (dependency !== name) visit(dependency);
        }
      }
      // After its dependencies, as Playwright sets them up.
      order.push(name);
    };
    for (const name of names) visit(name);
    return order;
  }

  /** What the function of the test or hook at `location` destructures. */
  private namesIn(location: Location, what: string): string[] {
    const read = this.callAt(location);
    if ('uses' in read) return read.uses;
    const subject = `which fixtures the ${what} at ${this.placeOf(location)} uses`;
    this.unread.add(cannotRead(subject, read.unread));
    return [];
  }

  private callAt(location: Location): ReturnType<typeof readUses> {
    const key = placeKey(location);
    let read = this.calls.get(key);
    if (!read) {
      read = readUses(location);
      this.calls.set(key, read);
    }
    return read;
  }

  private titlesOf(key: string, literal: Defined[]): Map<string, string> {
    let titles = this.titles.get(key);
    if (!titles) {
      // Playwright quotes the title as JSON does.
      const entries = literal.map(({ definition }): [string, string] => [
        `Fixture ${JSON.stringify(this.titleOf(definition))}`,
        definition.name,
      ]);
      titles = new Map(entries);
      this.titles.set(key, titles);
    }
    return titles;
  }

  /** The title a definition shows: its own, or without options the one of the definition it overrides. */
  private titleOf({ name, options }: FixtureDefinition): string {
    const titled =
      options ??
      (this.byName.get(name) ?? [])
        .map(({ definition }) => definition.options)
        .find((each) => typeof each?.title === 'string');
    return typeof titled?.title === 'string' ? titled.title : name;
  }

  private read(step: TestStep): void {
    const { location } = step;
    if (step.category === 'fixture' && location && !this.literals.has(placeKey(location))) {
      const read = readFixtures(location);
      const place = this.placeOf(location);
      const defined =
        'unread' in read
          ? read
          : read.fixtures.map((definition) => ({ definition: readable(definition), place }));
      this.literals.set(placeKey(location), defined);
      for (const each of 'unread' in defined ? [] : defined) {
        const named = this.byName.get(each.definition.name) ?? [];
        named.push(each);
        this.byName.set(each.definition.name, named);
      }
    }
    for (const inner of step.steps) this.read(inner);
  }

  private placeOf(location: Location): string {
    return `${relPath(this.root, location.file)}:${String(location.line)}`;
  }
}

const NO_NAME = 'it is defined by a computed name or a spread';

/** The options the reporter reads; a definition where one of them is no literal cannot be read. */
const READ_OPTIONS = ['scope', 'auto', 'title'];

function readable(definition: FixtureDefinition): FixtureDefinition {
  const { name, options } = definition;
  const unread = READ_OPTIONS.find((key) => {
    const value = options?.[key];
    return typeof value === 'object' && value !== null;
  });
  return unread
    ? { name, options: null, unread: `its ${unread} option is not a literal` }
    : definition;
}

function cannotRead(what: string, reason: string): string {
  return `could not read ${what} (${reason}), so the steps of a worker fixture it uses stay in the test that set it up.`;
}

/** Before Hooks and After Hooks, where Playwright sets up fixtures and runs hooks. */
function phasesOf(result: TestResult): TestStep[] {
  return result.steps.filter((step) => step.category === 'hook');
}

function placeKey({ file, line, column }: Location): string {
  return JSON.stringify([file, line, column]);
}

/** A fixture a test set up before its body. */
interface Setup {
  /** The given steps recorded in it, each with only the children recorded in it too. */
  steps: CapturedStep[];
  /** Where the step tree shows its definition. */
  definition: string;
}

interface Setups {
  /** The fixtures a test set up before its body, by name. */
  fixtures: Map<string, Setup>;
  /** The fixture each recorded step was recorded in, where it was one. */
  owners: Map<CapturedStep, string>;
}

/**
 * The fixtures a test set up before its body. The recorder nests a helper under the open line of its
 * phase, which may be another fixture's or a hook's, so each step is placed by its own mirror.
 */
function setupsIn(
  result: TestResult | undefined,
  nameOf: (step: TestStep) => string | null,
): Setups {
  const fixtures = new Map<string, Setup>();
  const owners = new Map<CapturedStep, string>();
  const recording = result && recordingOf(result);
  const steps = recording?.recorded?.steps ?? [];
  // In the order Playwright's step tree lists their mirrors: as recorded, the hooks' first.
  const recorded = steps.flatMap(function inOrder(step): CapturedStep[] {
    return [step, ...step.children.flatMap(inOrder)];
  });
  const mirrored = recording?.mirrored ?? {};
  const visit = (step: TestStep, around: string | null): void => {
    const fixture = step.category === 'fixture' ? nameOf(step) : around;
    // Only a fixture whose step shows a place has a name.
    if (fixture !== null && step.location && !fixtures.has(fixture)) {
      fixtures.set(fixture, { steps: [], definition: placeKey(step.location) });
    }
    const [next] = recorded;
    // Found as the hook refusals find it.
    if (next && isMirrored(step, next, mirrored)) {
      if (fixture !== null) owners.set(next, fixture);
      recorded.shift();
    }
    for (const inner of step.steps) visit(inner, fixture);
  };
  for (const step of result?.steps ?? []) if (step.title === BEFORE_HOOKS) visit(step, null);
  const collect = (list: CapturedStep[], parent: string | undefined): void => {
    for (const step of list) {
      const owner = owners.get(step);
      if (owner !== undefined && owner !== parent) {
        fixtures.get(owner)?.steps.push(within(step, owner, owners));
      }
      collect(step.children, owner);
    }
  };
  collect(steps, undefined);
  return { fixtures, owners };
}

/** `step` with only the children recorded in `owner` too. */
function within(
  step: CapturedStep,
  owner: string,
  owners: Map<CapturedStep, string>,
): CapturedStep {
  const children = step.children.filter((child) => owners.get(child) === owner);
  return { ...step, children: children.map((child) => within(child, owner, owners)) };
}

/** Whether `step` of Playwright's tree is the mirror of the recorded step `next`. */
function isMirrored(step: TestStep, next: CapturedStep, mirrored: Recording['mirrored']): boolean {
  const title = stepTitle(next.phase, next.narration);
  if (step.title !== title) return false;
  // A step whose call site could not be captured was mirrored without a location.
  return !step.location || mirrored[stepKey(title, step.location)] === next.phase;
}
