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
import { readTemplate, type TemplateRead } from '../source/parse.ts';

export interface StepTag {
  (strings: TemplateStringsArray, ...values: unknown[]): void;
  (text: string): void;
}

export const Given: StepTag = stepTag('given');
export const When: StepTag = stepTag('when');
export const Then: StepTag = stepTag('then');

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

function stepTag(phase: Phase): StepTag {
  const tag = (strings: TemplateStringsArray | string, ...values: unknown[]): void => {
    // Before asking what records, so that a run without a report refuses the same.
    checkText(phase, strings);
    const recorder = stepTarget();
    if (!recorder) return;
    const line = narration(strings, values, recorder, tag);
    const keeps = keepsSites();
    const mirror = stepMirror();
    const site = keeps || mirror ? siteOf(strings, tag) : null;
    // Kept for the lint alone: without it, a step records no site.
    recorder.openLine(phase, line, keeps ? site : null);
    mirror?.(stepTitle(phase, line), site);
  };
  return tag;
}

/** Refuses what only untyped code can pass, which would record a step without its text. */
function checkText(phase: Phase, text: unknown): void {
  if (typeof text === 'string' || (Array.isArray(text) && 'raw' in text)) return;
  throw new GivenError(
    `a step's text is a template or a string, as in ${tagOf(phase)}\`a guest\`; got ${printValue(text)}.`,
  );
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
