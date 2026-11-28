/** Per-worker state on the global object: the runner and each test file import separate copies of Core. */
export function shared<T>(key: string, init: () => T): T {
  const holder = globalThis as unknown as Record<symbol, T | undefined>;
  return (holder[Symbol.for(key)] ??= init());
}
