import {
  type CallSite,
  type CapturedNarration,
  type CapturedPart,
  type CapturedValue,
  piecesText,
  stepTitle,
  type SubstitutionShape,
  tagOf,
} from '../capture.ts';
import { type Format, formatWith, isFormatted, isLiteral, printValue } from '../printer.ts';
import { imageAttachment, readImage } from './images.ts';
import type { Recorder } from './recorder.ts';
import { stepTarget } from './running.ts';
import { GivenError } from '../errors.ts';
import { resolveName } from '../glossary/names.ts';
import { isTerm, type TermRef } from '../glossary/term.ts';
import type { ImageType, Phase } from '../schema.ts';
import { keepsSites, stepMirror, workerGlossary } from '../settings.ts';
import { captureCallSite } from '../source/call-site.ts';
import { spanRefusal, type TextPiece } from '../markdown/spans.ts';
import { functionParams, readTemplate, type TemplateRead } from '../source/parse.ts';

type Narrate = (strings: TemplateStringsArray | string, ...values: unknown[]) => void;

export interface ThenChain {
  Then: Narrate;
}

export interface StepTag<R> {
  (strings: TemplateStringsArray, ...values: unknown[]): R;
  (text: string): R;
  helper<A extends unknown[], T>(text: string, fn: (...args: A) => T): (...args: A) => T;
}

export const Given: StepTag<void> = stepTag('given', false);
export const When: StepTag<ThenChain> = stepTag('when', true);
export const Then: StepTag<void> = stepTag('then', false);

/**
 * Attaches to the open step: a string as text, a `Uint8Array`, `Buffer` or `ArrayBuffer` as the
 * image it holds, anything else as JSON. An SVG, as a string or bytes, says so in `contentType`.
 */
export function attach(
  label: string,
  content: unknown,
  { contentType }: { contentType?: ImageType } = {},
): void {
  if (typeof label !== 'string') {
    throw new GivenError('attachment labels are plain text; a template literal is fine.');
  }
  // Before asking what records, so that a run without a report refuses the same.
  const image = readImage(label, content, contentType);
  const recorder = stepTarget();
  if (!recorder) return;
  if (image) {
    recorder.attach(imageAttachment(label, image));
    return;
  }
  if (typeof content === 'string') {
    recorder.attach({ label, content, contentType: 'text' });
    return;
  }
  recorder.attach({ label, content: toJson(content), contentType: 'json' });
}

/** JSON that never throws: a bigint as its digits, a cycle as `[Circular]`. */
function toJson(content: unknown): string {
  const ancestors: unknown[] = [];
  const json: string | undefined = JSON.stringify(
    content,
    function (this: unknown, _key: string, value: unknown) {
      if (typeof value === 'bigint') return value.toString();
      if (typeof value !== 'object' || value === null) return value;
      while (ancestors.length > 0 && ancestors.at(-1) !== this) ancestors.pop();
      if (ancestors.includes(value)) return '[Circular]';
      ancestors.push(value);
      return value;
    },
    2,
  );
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- undefined for undefined and functions, whatever the typings say
  return json ?? 'null';
}

function stepTag(phase: Phase, chains: boolean) {
  const tag = (strings: TemplateStringsArray | string, ...values: unknown[]) => {
    const recorder = stepTarget();
    if (recorder) {
      const opened = narration(strings, values, recorder, tag);
      recordLine(phase, opened, strings, tag, (site) => {
        recorder.openLine(phase, opened, site);
      });
    }
    if (!chains) return undefined;
    const then: Narrate = (s, ...v) => {
      const r = stepTarget();
      if (r) {
        const chained = narration(s, v, r, then);
        recordLine('then', chained, s, then, (site) => {
          r.chainThen(chained, site);
        });
      }
    };
    return { Then: then };
  };
  return Object.assign(tag, {
    helper: <A extends unknown[], T>(text: string, fn: (...args: A) => T) =>
      helper(phase, text, fn),
  }) as StepTag<never>;
}

/**
 * Hands `record` where the caller of the tag `below` wrote the line, while the lint keeps sites,
 * and shows the line in the mirror. Without the lint a step keeps none, so it records as it did.
 */
function recordLine(
  phase: Phase,
  narration: CapturedNarration,
  strings: TemplateStringsArray | string,
  below: (...args: never[]) => unknown,
  record: (site: CallSite | null) => void,
): void {
  const keeps = keepsSites();
  const mirror = stepMirror();
  const site = keeps || mirror ? siteOf(strings, below) : null;
  record(keeps ? site : null);
  mirror?.line(phase, stepTitle(phase, narration), site);
}

// A template's strings are one object for each place in the source, which never moves.
const sites = new WeakMap<TemplateStringsArray, CallSite | null>();

/** Where the caller of `below` wrote the step line `strings`. */
function siteOf(
  strings: TemplateStringsArray | string,
  below: (...args: never[]) => unknown,
): CallSite | null {
  if (typeof strings === 'string') return captureCallSite(below);
  let site = sites.get(strings);
  if (site === undefined) {
    site = captureCallSite(below);
    sites.set(strings, site);
  }
  return site;
}

function helper<A extends unknown[], T>(phase: Phase, text: string, fn: (...args: A) => T) {
  const template = helperTemplate(phase, text, fn);
  // `kept` is the site the step keeps, none while the lint is off.
  const run = (args: A, kept: CallSite | null, within?: (title: string, body: () => T) => T): T => {
    const recorder = stepTarget();
    if (!recorder) return fn(...args);
    const parts: CapturedPart[] = template.map((piece) => {
      if (typeof piece === 'string') return { kind: 'literal', value: piece };
      const arg = args[piece.index];
      if (isTerm(arg)) return termPart(arg, piece.name);
      return valuePart(printValue(arg), piece.name, recorder, printValue);
    });
    const called = { parts };
    const body = () => fn(...args);
    return recorder.runHelper(
      phase,
      called,
      () => (within ? within(stepTitle(phase, called), body) : body()),
      kept,
    );
  };
  const call = (...args: A): T => {
    const mirror = stepMirror();
    const keeps = keepsSites();
    const site = mirror || keeps ? captureCallSite(call) : null;
    const kept = keeps ? site : null;
    if (!mirror) return run(args, kept);
    // Async, so that a refusal and what `fn` throws reject as the runner's own step does.
    const mirrored = async () =>
      await run(args, kept, (title, body) => mirror.helper(phase, title, site, body) as T);
    return mirrored() as T;
  };
  return call;
}

type TemplatePiece = string | { name: string; index: number };

/** `{name}` placeholders resolved against the function's parameters; `{{` and `}}` are braces. */
function helperTemplate(
  phase: Phase,
  text: string,
  fn: (...args: never[]) => unknown,
): TemplatePiece[] {
  const label = `${tagOf(phase)}.helper`;
  const pieces: TemplatePiece[] = [];
  let params: string[] | null | undefined;
  let literal = '';
  for (const token of text.split(/(\{\{|\}\}|\{[^{}]*\})/)) {
    if (token === '{{' || token === '}}') literal += token.charAt(0);
    else if (token.startsWith('{') && token.endsWith('}')) {
      const name = token.slice(1, -1);
      params ??= functionParams(fn);
      if (params === null) {
        throw new GivenError(
          `${label}: {${name}} cannot name a destructured parameter; take it as a plain parameter.`,
        );
      }
      const index = params.indexOf(name);
      if (index < 0) {
        throw new GivenError(`${label}: {${name}} names no parameter of the function.`);
      }
      if (literal) pieces.push(literal);
      literal = '';
      pieces.push({ name, index });
    } else literal += token;
  }
  if (literal) pieces.push(literal);
  const refusal = spanRefusal(
    `${label}'s text "${text}"`,
    pieces.map((piece) =>
      typeof piece === 'string' ? { literal: piece } : { substitution: `{${piece.name}}` },
    ),
  );
  if (refusal) throw new GivenError(refusal);
  return pieces;
}

const templates = new WeakMap<
  TemplateStringsArray,
  { read: TemplateRead; shapes: SubstitutionShape[]; refusal: string | null }
>();

function narration(
  strings: TemplateStringsArray | string,
  values: unknown[],
  recorder: Recorder,
  tag: (...args: never[]) => unknown,
): CapturedNarration {
  if (typeof strings === 'string') return { parts: [{ kind: 'literal', value: strings }] };
  if (values.length === 0) {
    return { parts: [{ kind: 'literal', value: strings[0] ?? '' }] };
  }
  let template = templates.get(strings);
  if (!template) {
    const site = siteOf(strings, tag);
    const read = site ? readTemplate(site, strings.raw) : { unread: 'no call site in the stack' };
    const shapes = 'substitutions' in read ? read.substitutions : [];
    template = { read, shapes, refusal: stepSpanRefusal(strings, shapes) };
    templates.set(strings, template);
  }
  const { read, shapes, refusal } = template;
  if ('unread' in read) recorder.unread(read.unread);
  if (refusal) throw new GivenError(refusal);
  const parts: CapturedPart[] = [];
  strings.forEach((literal, i) => {
    if (literal) parts.push({ kind: 'literal', value: literal });
    if (i < values.length) parts.push(substitutionPart(values[i], shapes[i], recorder));
  });
  return { parts };
}

function stepSpanRefusal(
  strings: TemplateStringsArray,
  shapes: SubstitutionShape[],
): string | null {
  const pieces: TextPiece[] = [];
  strings.raw.forEach((literal, i) => {
    pieces.push({ literal });
    if (i < strings.length - 1) pieces.push({ substitution: substitutionAsWritten(shapes[i]) });
  });
  return spanRefusal(`the step "${piecesText(pieces)}"`, pieces);
}

function substitutionAsWritten(shape: SubstitutionShape | undefined): string {
  if (!shape) return '${…}';
  if (shape.kind !== 'phrase') return '${' + shape.text + '}';
  return '${' + `${shape.name} ? '${shape.whenTrue}' : '${shape.whenFalse}'` + '}';
}

function substitutionPart(
  value: unknown,
  shape: SubstitutionShape | undefined,
  recorder: Recorder,
): CapturedPart {
  if (isTerm(value)) return termPart(value, expressionOf(shape));
  if (isLiteral(value)) {
    const part = valuePart(printValue(value.value), expressionOf(shape), recorder, printValue);
    return { ...part, literal: true };
  }
  if (isFormatted(value)) {
    const format = value.format as Format<unknown>;
    return valuePart(value.text, expressionOf(shape), recorder, (v) => formatWith(v, format));
  }
  if (shape?.kind === 'phrase') {
    const phrases = { true: shape.whenTrue, false: shape.whenFalse };
    const part = valuePart(printValue(value), shape.name, recorder, (v) =>
      v === true ? phrases.true : v === false ? phrases.false : printValue(v),
    );
    return { ...part, phrases };
  }
  return valuePart(printValue(value), expressionOf(shape), recorder, printValue);
}

function valuePart(
  rendered: string,
  expression: string | null,
  recorder: Recorder,
  render: (rowValue: unknown) => string,
): CapturedValue {
  const row = recorder.row;
  const rowRendered =
    expression !== null && row && Object.hasOwn(row, expression) ? render(row[expression]) : null;
  return { kind: 'value', rendered, expression, literal: false, phrases: null, rowRendered };
}

/** A term ref, checked against the glossary when the adapter configured one. */
function termPart(ref: TermRef, expression: string | null): CapturedPart {
  const worker = workerGlossary();
  if (worker && !resolveName(worker.glossary, ref.name)) {
    throw new GivenError(`${expression ?? `term('${ref.name}')`} names no term of ${worker.file}.`);
  }
  return { kind: 'term', name: ref.name, display: ref.display, expression };
}

function expressionOf(shape: SubstitutionShape | undefined): string | null {
  if (!shape) return null;
  return shape.kind === 'phrase' ? shape.name : shape.text;
}
