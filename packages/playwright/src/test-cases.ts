// What the reporter reads of Playwright's tests, attempts and errors in more than one place: where a
// test sits, its scenario(…), and what ran in its hooks.
import { stripVTControlCharacters } from 'node:util';
import { relPath } from '@given-js/core/adapter';
import type { Suite, TestCase, TestError, TestResult, TestStep } from '@playwright/test/reporter';
import { annotationOf, BEFORE_HOOKS, type GivenAnnotation, SEPARATOR } from './recording.ts';

export interface Place {
  file: string;
  /** The titled describes around the test, outermost first. */
  describes: string[];
  project: string;
}

// Read several times for each test, once the run has ended.
const places = new WeakMap<TestCase, Place>();
const givens = new WeakMap<TestCase, GivenAnnotation | null>();

export function placeOf(test: TestCase): Place {
  let place = places.get(test);
  if (!place) {
    place = walkedPlace(test);
    places.set(test, place);
  }
  return place;
}

function walkedPlace(test: TestCase): Place {
  const place: Place = { file: test.location.file, describes: [], project: '' };
  for (let suite: Suite | undefined = test.parent; suite; suite = suite.parent) {
    if (suite.type === 'describe' && suite.title) place.describes.unshift(suite.title);
    // A helper may declare the test, whose own location is then the helper's file.
    if (suite.type === 'file' && suite.location) place.file = suite.location.file;
    if (suite.type === 'project') place.project = suite.title;
  }
  return place;
}

export function givenOf(test: TestCase): GivenAnnotation | null {
  let given = givens.get(test);
  if (given === undefined) {
    given = annotationOf(test.annotations, test.location);
    givens.set(test, given);
  }
  return given;
}

/** The test as a message names it. */
export function nameOf(test: TestCase, root: string): string {
  const { file, describes } = placeOf(test);
  return [relPath(root, file), ...describes, test.title].join(SEPARATOR);
}

/** Before Hooks and After Hooks, where Playwright sets up fixtures and runs hooks. */
export function phasesOf(result: TestResult): TestStep[] {
  return result.steps.filter((step) => step.category === 'hook');
}

/** Every step inside the hooks and fixtures Playwright runs before and after the test body. */
export function hookSteps(result: TestResult): { step: TestStep; after: boolean }[] {
  return phasesOf(result).flatMap((hook) => {
    const after = hook.title !== BEFORE_HOOKS;
    return withInner(hook).map((step) => ({ step, after }));
  });
}

function withInner(step: TestStep): TestStep[] {
  return [step, ...step.steps.flatMap(withInner)];
}

/** Whether only hooks and fixtures failed, so the body reached no verdict of its own. */
export function failedInHooks(result: TestResult): boolean {
  const inHooks = new Set<string>();
  for (const { step } of hookSteps(result)) if (step.error) inHooks.add(errorKey(step.error));
  return inHooks.size > 0 && result.errors.every((error) => inHooks.has(errorKey(error)));
}

/**
 * Whether the hooks and fixtures before the body let it run. A soft failure marks the step they run
 * under as a thrown one does, but only a body that ran has steps of its own, beside the hooks'.
 */
export function setupPassed(result: TestResult): boolean {
  const setup = result.steps.find((step) => step.title === BEFORE_HOOKS);
  if (!setup) return false;
  return !setup.error || result.steps.some((step) => step.category !== 'hook');
}

function errorKey(error: TestError): string {
  return error.stack ?? error.message ?? error.value ?? '';
}

/** Playwright hands over an error's name in front of its message; a timeout has none. */
export function named(error: TestError): { name: string; message: string } {
  const text = stripVTControlCharacters(error.message ?? error.value ?? '');
  const [, name, message] = /^([A-Z]\w*): ([\s\S]*)$/.exec(text) ?? [];
  return { name: name ?? 'Error', message: message ?? text };
}
