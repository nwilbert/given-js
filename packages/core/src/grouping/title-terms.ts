// A declared title beside the one the runner shows, which says what became of its substitutions.
import { isDeepStrictEqual } from 'node:util';
import type { TitlePiece } from '../capture.ts';
import { escapedRegExp } from '../strings.ts';

/** A piece of a title one scenario shows: nothing in it stands for a column. */
export type ShownPiece = Exclude<TitlePiece, { shape: unknown }>;

/**
 * The declared title as the report takes it, or null where the `shown` ones, one for each case, do
 * not read as it does. With a row in its scope, a `${…}` that is no term stays, for grouping to give a
 * column or refuse. Without, it is the same in every case, and becomes text.
 */
export function resolvedTitle(
  title: TitlePiece[] | null,
  shown: readonly string[],
  hasRow: boolean,
): TitlePiece[] | null {
  if (!title?.some((piece) => 'substitution' in piece && isWritten(piece.substitution))) {
    return title;
  }
  const resolved =
    hasRow || !title.some(isConstant)
      ? shown.every((each) => textsIn(title.map(patternOf), each))
        ? title
        : null
      : withConstants(title, shown);
  if (resolved || !title.some((piece) => 'term' in piece)) return resolved;
  // A handle may have become part of a longer text, as in ${`by ${terms.guest}`}.
  return resolvedTitle(title.map(withoutTerm), shown, hasRow);
}

/**
 * The title with its constants as text, or null where that text cannot be told from what stands
 * beside it: it could end in more than one place, or reads differently in another case.
 */
function withConstants(title: TitlePiece[], shown: readonly string[]): TitlePiece[] | null {
  const runs = textRuns(title);
  const patterns = runs.map((run) => run.map(patternOf).join(''));
  // The first match gives each piece as little as it can, the second as much, so a split that is the
  // same in both is the only one.
  const greedy = patterns.map((pattern) => pattern.replaceAll(ANY, '.*'));
  const splits = shown.map((each) => {
    const texts = textsIn(patterns, each);
    return isDeepStrictEqual(texts, textsIn(greedy, each)) ? texts : null;
  });
  const [first] = splits;
  if (!first) return null;
  const isText = ([piece]: TitlePiece[]) => piece !== undefined && isTextual(piece);
  const agree = splits.every((texts) =>
    runs.every((run, i) => !isText(run) || texts?.[i] === first[i]),
  );
  if (!agree) return null;
  return runs.flatMap((run, i) => (isText(run) ? [{ literal: first[i] ?? '' }] : run));
}

/** The title's pieces, those that are text in every case together where they are adjacent. */
function textRuns(title: TitlePiece[]): TitlePiece[][] {
  const runs: TitlePiece[][] = [];
  for (const piece of title) {
    const before = runs.at(-1);
    if (before?.every(isTextual) && isTextual(piece)) before.push(piece);
    else runs.push([piece]);
  }
  return runs;
}

/** The title as one case shows it: the declared one's term refs, and the runner's text around them. */
export function shownTitle(title: TitlePiece[], shown: string): ShownPiece[] {
  const texts = title.some((piece) => 'term' in piece)
    ? textsIn(title.map(patternOf), shown)
    : null;
  if (!texts) return [{ literal: shown }];
  return title.map((piece, i) => ('shape' in piece ? { literal: texts[i] ?? '' } : piece));
}

/** Whether a substitution is a `${…}`; Vitest's `$name` is none. */
function isWritten(substitution: string): boolean {
  return substitution.startsWith('${');
}

function isConstant(piece: TitlePiece): boolean {
  return 'shape' in piece && isWritten(piece.substitution);
}

function isTextual(piece: TitlePiece): boolean {
  return 'literal' in piece || isConstant(piece);
}

function withoutTerm(piece: TitlePiece): TitlePiece {
  if (!('term' in piece)) return piece;
  const { substitution } = piece;
  return { substitution, shape: { kind: 'expression', text: substitution.slice(2, -1) } };
}

/** What `shown` reads for each pattern, or null where it is no such title. */
function textsIn(patterns: string[], shown: string): string[] | null {
  const whole = patterns.map((pattern) => `(${pattern})`).join('');
  return new RegExp(`^${whole}$`, 's').exec(shown)?.slice(1) ?? null;
}

const ANY = '.*?';

function patternOf(piece: TitlePiece): string {
  if ('shape' in piece) return ANY;
  return escapedRegExp('term' in piece ? piece.term.display : piece.literal);
}
