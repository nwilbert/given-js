import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RunnerError } from '../capture.ts';
import { inside, posix } from '../paths.ts';
import type { ErrorCause, ErrorInfo, TracebackFrame } from '../schema.ts';

export interface ErrorContext {
  root: string;
  /** Directories whose frames count as internal, such as the adapter's own. */
  internalPaths: string[];
  /** Each file's lines, read once per report. */
  sources: Map<string, string[] | null>;
}

const CONNECTOR = 'The error above caused the one below.';
// Core's own sources (src/ or dist/), whose frames a reader never needs.
const CORE_DIR = fileURLToPath(new URL('..', import.meta.url));

export function toErrorInfo(
  error: RunnerError,
  further: RunnerError[],
  context: ErrorContext,
): ErrorInfo {
  const chain: RunnerError[] = [];
  // A chain that leads back into itself ends where it would repeat.
  for (let cause = error.cause; cause && cause !== error && !chain.includes(cause);) {
    chain.push(cause);
    cause = cause.cause;
  }
  return {
    message: error.message,
    frames: frames(error, context),
    error_tail: tail(error),
    causes: chain.reverse().map((cause): ErrorCause => ({
      frames: frames(cause, context),
      error_tail: tail(cause),
      connector: CONNECTOR,
    })),
    further: further.map((e) => toErrorInfo(e, [], context)),
  };
}

function tail(error: RunnerError): string {
  const headline = error.message ? `${error.name}: ${error.message}` : error.name;
  return error.diff ? `${headline}\n\n${error.diff}` : headline;
}

function frames(error: RunnerError, context: ErrorContext): TracebackFrame[] {
  return [...error.frames].reverse().map((frame) => {
    const { path, internal, readable } = located(frame.file, context);
    return {
      path,
      line: frame.line,
      func: frame.func,
      code: readable && isSource(frame.file, context) ? sourceLine(frame, context.sources) : '',
      is_internal: internal,
    };
  });
}

/**
 * How a frame's file is shown: relative to the root, a dependency's from its last
 * `node_modules/` as pytest-given shows `site-packages/`. Node's own, a dependency's, Core's and
 * the adapter's frames are internal.
 */
function located(
  file: string,
  context: ErrorContext,
): { path: string; internal: boolean; readable: boolean } {
  const path = posix(file);
  if (path.startsWith('node:')) return { path, internal: true, readable: false };
  if (!isAbsolute(file)) {
    return { path, internal: `/${path}`.includes('/node_modules/'), readable: true };
  }
  const dependency = path.lastIndexOf('/node_modules/');
  if (dependency >= 0) return { path: path.slice(dependency + 1), internal: true, readable: true };
  const internal = [CORE_DIR, ...context.internalPaths].some((dir) => inside(dir, file) !== null);
  return { path: inside(context.root, file) ?? path, internal, readable: true };
}

/**
 * Whether a frame's file may be quoted. A merged blob's stack can name any file of the machine, and
 * a report may be published: outside the project, only a module is one.
 */
function isSource(file: string, context: ErrorContext): boolean {
  return MODULE.test(file) || inside(context.root, file) !== null;
}

const MODULE = /\.[cm]?[jt]sx?$/i;

function sourceLine(
  { file, line }: RunnerError['frames'][number],
  sources: ErrorContext['sources'],
): string {
  let lines = sources.get(file);
  if (lines === undefined) {
    try {
      lines = readFileSync(file, 'utf8').split(/\r?\n/);
    } catch {
      lines = null;
    }
    sources.set(file, lines);
  }
  return lines?.[line - 1] ?? '';
}
