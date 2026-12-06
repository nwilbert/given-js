/** A thrown value's message, whatever was thrown. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether a worker's error, serialized and so no GivenError instance any more, is Given.js's refusal. */
export function isRefusal(error: { name?: string }): boolean {
  return error.name === 'GivenError';
}
