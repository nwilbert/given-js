import { afterEach, describe, expect, test, vi } from 'vitest';
import { setEnv, setWorkerEnv, workerEnv } from '../src/settings.ts';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the settings the main process hands its workers', () => {
  test('reach a worker as setWorkerEnv set them', () => {
    vi.stubEnv('GIVEN_LOCALE', undefined);
    vi.stubEnv('GIVEN_STEP_SITES', undefined);
    setWorkerEnv({ locale: 'de-DE', sites: true });
    expect(workerEnv()).toEqual({ locale: 'de-DE', sites: true });
  });

  test("clear what an earlier run in the process set, so a worker takes Core's defaults", () => {
    vi.stubEnv('GIVEN_LOCALE', 'left over from another run');
    vi.stubEnv('GIVEN_STEP_SITES', '1');
    setWorkerEnv({ locale: undefined, sites: false });
    expect(process.env.GIVEN_LOCALE).toBeUndefined();
    expect(process.env.GIVEN_STEP_SITES).toBeUndefined();
    expect(workerEnv()).toEqual({ sites: false });
  });

  test('setEnv sets a value, and removes the variable for none', () => {
    vi.stubEnv('GIVEN_TEST_SETTING', undefined);
    setEnv('GIVEN_TEST_SETTING', 'value');
    expect(process.env.GIVEN_TEST_SETTING).toBe('value');
    setEnv('GIVEN_TEST_SETTING', undefined);
    expect('GIVEN_TEST_SETTING' in process.env).toBe(false);
  });
});
