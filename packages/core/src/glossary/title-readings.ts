// A scenario's declared title with its term refs. A title is a string by the time a runner has it,
// but JavaScript turns each handle in it into text right before it calls the scenario(…) beside it.
import type { CallSite, LoggedReading } from '../capture.ts';
import { shared } from '../shared.ts';
import { readScenarioCall, type ScenarioCall } from '../source/parse.ts';
import { takeReadings } from './term.ts';

/** The call that declares the `scenario(…)` at `site`, its title's handles as term refs. */
export function declaredScenario(
  site: CallSite | null,
  rowKeys: readonly string[] = [],
): ScenarioCall | null {
  const call = JSON.stringify(site);
  return readScenarioCall(
    site,
    (start) => readingsFor(`${site?.file ?? ''}:${String(start)}`, call),
    rowKeys,
  );
}

/**
 * The handles turned into text since the test before. A test's details may call `scenario(…)` twice, as
 * Playwright's do to add an annotation; where the same call comes again, a loop has come round.
 */
function readingsFor(test: string, call: string): readonly LoggedReading[] {
  const s = shared<State>('given-js.title-readings', () => ({ test: '', calls: [], readings: [] }));
  if (s.test !== test || s.calls.includes(call)) {
    s.test = test;
    s.calls = [];
    s.readings = [];
  }
  s.calls.push(call);
  s.readings.push(...takeReadings());
  return s.readings;
}

interface State {
  /** The call that declares the test whose title the readings are for. */
  test: string;
  /** The `scenario(…)` calls in its details so far. */
  calls: string[];
  readings: LoggedReading[];
}
