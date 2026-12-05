import { fileURLToPath } from 'node:url';
import { relPath } from '../report/identity.ts';
import type { SourceLocation } from '../schema.ts';

export interface CallSite {
  file: string;
  line: number;
  column: number;
}

/**
 * The caller of `below`, read from the `stack` text: runners map that text to the original
 * file, while structured frames keep the transformed position.
 */
export function captureCallSite(below: (...args: never[]) => unknown): CallSite | null {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 1;
  const holder: { stack?: string } = {};
  Error.captureStackTrace(holder, below);
  Error.stackTraceLimit = limit;
  const last = holder.stack?.split('\n').at(-1);
  return last === undefined ? null : parseCallSiteLine(last);
}

export function parseCallSiteLine(line: string): CallSite | null {
  const trimmed = line.trim();
  const location = /\(([^()]+)\)$/.exec(trimmed)?.[1] ?? /^at (.+)$/.exec(trimmed)?.[1];
  if (location === undefined) return null;
  const match = /^(.+?)(?:\?[^:]*)?:(\d+):(\d+)$/.exec(location);
  if (!match?.[1]) return null;
  const file = match[1].startsWith('file:') ? fileURLToPath(match[1]) : match[1];
  return { file, line: Number(match[2]), column: Number(match[3]) };
}

/** `file:line` relative to the working directory, for messages. */
export function describeSite(site: CallSite, withColumn = false): string {
  const path = relPath(process.cwd(), site.file);
  return `${path}:${String(site.line)}${withColumn ? `:${String(site.column)}` : ''}`;
}

/** Where the call is, as a report locates it. */
export function sourceLocation(root: string, site: CallSite | null): SourceLocation | null {
  return site ? { relpath: relPath(root, site.file), line: site.line } : null;
}
