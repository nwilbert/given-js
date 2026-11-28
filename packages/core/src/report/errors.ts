import { readFileSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ErrorCause, ErrorInfo, TracebackFrame } from '../schema.ts';

/** An error as a runner reports it, its frames innermost first and already source-mapped. */
export interface RunnerError {
  name: string;
  message: string;
  frames: { file: string; line: number; column: number; func: string }[];
  diff: string | null;
  cause: RunnerError | null;
}

export interface ErrorContext {
  root: string;
  /** Directories whose frames count as internal, such as the adapter's own. */
  internalPaths: string[];
}

const CONNECTOR = 'The error above caused the one below.';
// Core's own sources (src/ or dist/), whose frames a reader never needs.
const CORE_DIR = posix(fileURLToPath(new URL('..', import.meta.url)));

export function toErrorInfo(
  error: RunnerError,
  further: RunnerError[],
  context: ErrorContext,
): ErrorInfo {
  const chain: RunnerError[] = [];
  for (let cause = error.cause; cause; cause = cause.cause) chain.push(cause);
  return {
    message: error.message,
    frames: frames(error, context),
    error_tail: tail(error),
    causes: chain.reverse().map((cause): ErrorCause => ({
      frames: frames(cause, context),
      error_tail: tail(cause),
      connector: CONNECTOR,
    })),
    further: further.map((e) => ({ ...toErrorInfo(e, [], context), further: [] })),
  };
}

function tail(error: RunnerError): string {
  const headline = error.message ? `${error.name}: ${error.message}` : error.name;
  return error.diff ? `${headline}\n\n${error.diff}` : headline;
}

function frames(error: RunnerError, context: ErrorContext): TracebackFrame[] {
  return [...error.frames].reverse().map((frame) => ({
    path: displayPath(frame.file, context.root),
    line: frame.line,
    func: frame.func,
    code: sourceLine(frame.file, frame.line),
    is_internal: isInternal(frame.file, context),
  }));
}

/** Relative to the root; a dependency's frame from its last `node_modules/`, as pytest-given shows `site-packages/`. */
function displayPath(file: string, root: string): string {
  if (!isAbsolute(file)) return posix(file);
  const path = posix(file);
  const dependency = path.lastIndexOf('/node_modules/');
  if (dependency >= 0) return path.slice(dependency + 1);
  const rel = relative(root, file);
  return rel.startsWith('..') || isAbsolute(rel) ? posix(file) : posix(rel);
}

function isInternal(file: string, context: ErrorContext): boolean {
  const path = posix(file);
  return (
    path.startsWith('node:') ||
    path.includes('/node_modules/') ||
    path.includes('/@given-js/') ||
    path.startsWith(CORE_DIR) ||
    context.internalPaths.some((p) => path.startsWith(posix(p)))
  );
}

const sources = new Map<string, string[] | null>();

function sourceLine(file: string, line: number): string {
  let lines = sources.get(file);
  if (lines === undefined) {
    try {
      lines = file.startsWith('node:') ? null : readFileSync(file, 'utf8').split(/\r?\n/);
    } catch {
      lines = null;
    }
    sources.set(file, lines);
  }
  return lines?.[line - 1] ?? '';
}

function posix(path: string): string {
  return path.replaceAll('\\', '/');
}
