import { type CapturedNarration, type CapturedPart, type CapturedValue, tagOf } from './capture.ts';
import { type Format, formatWith, isFormatted, isLiteral, printValue } from './printer.ts';
import { type Recorder, stepTarget, warnOnce } from './recorder.ts';
import { GivenError } from './errors.ts';
import { resolveName } from './glossary/read.ts';
import { isTerm, type TermRef } from './glossary/term.ts';
import type { Phase } from './schema.ts';
import { workerGlossary } from './settings.ts';
import { captureCallSite } from './source/call-site.ts';
import { refuseSpans, spanRefusal, type TextPiece } from './spans.ts';
import { functionParams, type HoleShape, readTemplate, type TemplateRead } from './source/parse.ts';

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

/** Attaches to the open step: a string as text, anything else as JSON. */
export function attach(label: string, content: unknown): void {
  if (typeof label !== 'string') {
    throw new GivenError('Given.js: attachment labels are plain text; a template literal is fine.');
  }
  if (content instanceof Uint8Array) {
    throw new GivenError('Given.js: images arrive with the Playwright spec; attach text or JSON.');
  }
  const recorder = recording();
  if (!recorder) return;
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
    const recorder = recording();
    if (recorder) recorder.openLine(phase, narration(strings, values, recorder, tag));
    if (!chains) return undefined;
    const then: Narrate = (s, ...v) => {
      const r = recording();
      if (r) r.chainThen(narration(s, v, r, then));
    };
    return { Then: then };
  };
  return Object.assign(tag, {
    helper: <A extends unknown[], T>(text: string, fn: (...args: A) => T) =>
      helper(phase, text, fn),
  }) as StepTag<never>;
}

function helper<A extends unknown[], T>(phase: Phase, text: string, fn: (...args: A) => T) {
  const template = helperTemplate(phase, text, fn);
  return (...args: A): T => {
    const recorder = recording();
    if (!recorder) return fn(...args);
    const parts: CapturedPart[] = template.map((piece) => {
      if (typeof piece === 'string') return { kind: 'literal', value: piece };
      const arg = args[piece.index];
      if (isTerm(arg)) return termPart(arg, piece.name);
      return valuePart(printValue(arg), piece.name, recorder, printValue);
    });
    return recorder.runHelper(phase, { parts }, () => fn(...args));
  };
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
          `Given.js: ${label}: {${name}} cannot name a destructured parameter; take it as a plain parameter.`,
        );
      }
      const index = params.indexOf(name);
      if (index < 0) {
        throw new GivenError(`Given.js: ${label}: {${name}} names no parameter of the function.`);
      }
      if (literal) pieces.push(literal);
      literal = '';
      pieces.push({ name, index });
    } else literal += token;
  }
  if (literal) pieces.push(literal);
  refuseSpans(
    `${label}'s text "${text}"`,
    pieces.map((piece) =>
      typeof piece === 'string' ? { literal: piece } : { hole: `{${piece.name}}` },
    ),
  );
  return pieces;
}

function recording(): Recorder | null {
  const recorder = stepTarget();
  if (!recorder) return null;
  if (!recorder.scenario) {
    warnOnce(
      `no-scenario:${recorder.testId}`,
      `Given.js: test "${recorder.name}" is without scenario(…), so its steps record nothing.`,
    );
    return null;
  }
  return recorder;
}

const templates = new WeakMap<
  TemplateStringsArray,
  { read: TemplateRead; refusal: string | null }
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
    const site = captureCallSite(tag);
    const read = site ? readTemplate(site, strings.raw) : { unread: 'no call site in the stack' };
    template = { read, refusal: stepSpanRefusal(strings, 'holes' in read ? read.holes : []) };
    templates.set(strings, template);
  }
  const { read, refusal } = template;
  if ('unread' in read) recorder.unread(read.unread);
  if (refusal) throw new GivenError(refusal);
  const shapes = 'holes' in read ? read.holes : [];
  const parts: CapturedPart[] = [];
  strings.forEach((literal, i) => {
    if (literal) parts.push({ kind: 'literal', value: literal });
    if (i < values.length) parts.push(holePart(values[i], shapes[i], recorder));
  });
  return { parts };
}

function stepSpanRefusal(strings: TemplateStringsArray, shapes: HoleShape[]): string | null {
  const pieces: TextPiece[] = [];
  strings.raw.forEach((literal, i) => {
    pieces.push({ literal });
    if (i < strings.length - 1) pieces.push({ hole: holeAsWritten(shapes[i]) });
  });
  const shown = pieces.map((piece) => ('literal' in piece ? piece.literal : piece.hole)).join('');
  return spanRefusal(`the step "${shown}"`, pieces);
}

function holeAsWritten(shape: HoleShape | undefined): string {
  if (!shape) return '${…}';
  if (shape.kind !== 'phrase') return '${' + shape.text + '}';
  return '${' + `${shape.name} ? '${shape.whenTrue}' : '${shape.whenFalse}'` + '}';
}

function holePart(value: unknown, shape: HoleShape | undefined, recorder: Recorder): CapturedPart {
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
    expression !== null && row && expression in row ? render(row[expression]) : null;
  return { kind: 'value', rendered, expression, literal: false, phrases: null, rowRendered };
}

/** A term ref, checked against the glossary when the adapter configured one. */
function termPart(ref: TermRef, expression: string | null): CapturedPart {
  const worker = workerGlossary();
  if (worker && !resolveName(worker.glossary, ref.name)) {
    throw new GivenError(
      `Given.js: ${expression ?? `term('${ref.name}')`} names no term of ${worker.file}.`,
    );
  }
  return { kind: 'term', name: ref.name, display: ref.display, expression };
}

function expressionOf(shape: HoleShape | undefined): string | null {
  if (!shape) return null;
  return shape.kind === 'phrase' ? shape.name : shape.text;
}
