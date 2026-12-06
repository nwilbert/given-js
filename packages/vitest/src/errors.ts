/**
 * A message as printed where nothing else names Given.js: its errors' messages leave the name to
 * the error's type, as pytest-given's do, and a log line or the terminal has none.
 */
export function prefixed(message: string): string {
  return `Given.js: ${message}`;
}

/** A thrown value's message, whatever was thrown. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether a worker's error, serialized and so no GivenError instance any more, is Given.js's refusal. */
export function isRefusal(error: { name?: string }): boolean {
  return error.name === 'GivenError';
}
