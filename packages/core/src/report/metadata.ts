import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, resolve } from 'node:path';
import type { Tool } from '../schema.ts';

interface NamedVersion {
  name: string;
  version: string | null;
}

export interface CollectedMetadata {
  tools: Tool[];
  commitSha: string | null;
  project: string;
}

/** The nearest directory at or above `start` holding a package.json. */
export function findProjectRoot(start: string): string {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'package.json'))) return dir;
    if (dirname(dir) === dir) return resolve(start);
  }
}

export function collectMetadata(
  root: string,
  testFiles: string[],
  versions: { runner: NamedVersion; recorder: NamedVersion },
): CollectedMetadata {
  return {
    tools: [
      ...languages(root, testFiles),
      { role: 'runtime', name: 'Node.js', version: process.versions.node },
      { role: 'runner', ...versions.runner },
      { role: 'recorder', ...versions.recorder },
    ],
    commitSha: commitSha(root),
    project: projectName(root),
  };
}

const TYPESCRIPT = new Set(['.ts', '.tsx', '.mts', '.cts']);
const JAVASCRIPT = new Set(['.js', '.jsx', '.mjs', '.cjs']);

function languages(root: string, files: string[]): Tool[] {
  const tools: Tool[] = [];
  for (const file of files) {
    const ext = extname(file);
    const name = TYPESCRIPT.has(ext) ? 'TypeScript' : JAVASCRIPT.has(ext) ? 'JavaScript' : null;
    if (!name || tools.some((t) => t.name === name)) continue;
    tools.push({
      role: 'language',
      name,
      version: name === 'TypeScript' ? typescriptVersion(root) : ecmaScriptEdition(),
    });
  }
  return tools;
}

function typescriptVersion(root: string): string | null {
  try {
    const require = createRequire(join(root, 'package.json'));
    const manifest = JSON.parse(
      readFileSync(require.resolve('typescript/package.json'), 'utf8'),
    ) as {
      version?: string;
    };
    return manifest.version ?? null;
  } catch {
    return null;
  }
}

/** The newest ECMAScript edition whose additions the runtime has. */
function ecmaScriptEdition(): string {
  const has = (value: unknown) => typeof value === 'function';
  const g = globalThis as Record<string, unknown>;
  const regExp = RegExp as unknown as Record<string, unknown>;
  const object = Object as unknown as Record<string, unknown>;
  if (has(regExp.escape) && has((g.Iterator as Record<string, unknown> | undefined)?.from))
    return 'ES2025';
  if (has(object.groupBy)) return 'ES2024';
  return 'ES2023';
}

function commitSha(root: string): string | null {
  for (const name of ['GITHUB_SHA', 'CI_COMMIT_SHA', 'BUILDKITE_COMMIT']) {
    const value = process.env[name];
    if (value) return value;
  }
  try {
    return (
      execFileSync('git', ['rev-parse', 'HEAD'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim() || null
    );
  } catch {
    return null;
  }
}

function projectName(root: string): string {
  try {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      name?: unknown;
    };
    if (typeof manifest.name === 'string' && manifest.name) return manifest.name;
  } catch {
    // no package.json, or not JSON: fall back to the directory's name
  }
  return basename(resolve(root));
}
