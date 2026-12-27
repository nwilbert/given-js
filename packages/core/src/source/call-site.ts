import { fileURLToPath } from 'node:url';
import type { CallSite, RunnerError } from '../capture.ts';
import { relPath } from '../paths.ts';

/**
 * The caller of `below`, read from the `stack` text: runners map that text to the original
 * file, while structured frames keep the transformed position. The innermost of `depth` frames that
 * has a place.
 */
export function captureCallSite(below: (...args: never[]) => unknown, depth = 1): CallSite | null {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = depth;
  const holder: { stack?: string } = {};
  Error.captureStackTrace(holder, below);
  Error.stackTraceLimit = limit;
  const sites = holder.stack?.split('\n').map(parseCallSiteLine);
  return sites?.find((site) => site !== null) ?? null;
}

export function parseCallSiteLine(line: string): CallSite | null {
  const frame = /^at (.+)$/.exec(line.trim())?.[1];
  if (frame === undefined) return null;
  // `at fn (location)` or a bare `at location`; the location itself may hold parentheses.
  const location = frame.endsWith(')') ? frame.slice(frame.indexOf('(') + 1, -1) : frame;
  const match = /^(.+?)(?:\?[^:]*)?:(\d+):(\d+)$/.exec(location);
  if (!match?.[1]) return null;
  const file = match[1].startsWith('file:') ? fileURLToPath(match[1]) : match[1];
  return { file, line: Number(match[2]), column: Number(match[3]) };
}

/** The frames of an error's `stack` text, which runners map to the original files. */
export function stackFrames(stack: string): RunnerError['frames'] {
  return stack.split('\n').flatMap((line) => {
    // The message comes first, and may hold an `at` of its own.
    const frame = /^\s+at (?:async )?(.+)$/.exec(line)?.[1];
    const site = frame === undefined ? null : parseCallSiteLine(`at ${frame}`);
    if (!frame || !site) return [];
    const func = frame.endsWith(')') ? frame.slice(0, frame.indexOf(' (')) : '';
    return [{ ...site, func }];
  });
}

/** `file:line` relative to the working directory, for messages. */
export function describeSite(site: CallSite, withColumn = false): string {
  const path = relPath(process.cwd(), site.file);
  return `${path}:${String(site.line)}${withColumn ? `:${String(site.column)}` : ''}`;
}
