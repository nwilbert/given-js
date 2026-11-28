import type { CapturedNarration, CapturedPart, CapturedValue } from './capture.ts';
import { type Format, formatWith, isFormatted, isLiteral, printValue } from './printer.ts';
import { currentRecorder, type Recorder, warnOnce } from './recorder.ts';
import { GivenError } from './errors.ts';
import { type GlossaryOptions, readGlossary, resolveName } from './glossary/read.ts';
import { isTerm, type TermRef } from './glossary/term.ts';
import type { Glossary, Phase } from './schema.ts';
import { captureCallSite } from './source/call-site.ts';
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
    throw new TypeError('Given.js: attachment labels are plain text; a template literal is fine.');
  }
  if (content instanceof Uint8Array) {
    throw new TypeError('Given.js: images arrive with the Playwright spec; attach text or JSON.');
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
      return valuePart(printValue(arg), piece.name, recorder, (v) => printValue(v));
    });
    const holes = template.some((piece) => typeof piece !== 'string');
    return recorder.runHelper(phase, { parts, holes }, () => fn(...args));
  };
}

type TemplatePiece = string | { name: string; index: number };

/** `{name}` placeholders resolved against the function's parameters; `{{` and `}}` are braces. */
function helperTemplate(
  phase: Phase,
  text: string,
  fn: (...args: never[]) => unknown,
): TemplatePiece[] {
  const label = `${phase[0]?.toUpperCase() ?? ''}${phase.slice(1)}.helper`;
  const pieces: TemplatePiece[] = [];
  let params: string[] | null | undefined;
  let literal = '';
  for (const token of text.split(/(\{\{|\}\}|\{[^{}]*\})/)) {
    if (token === '{{' || token === '}}') literal += token.charAt(0);
    else if (token.startsWith('{') && token.endsWith('}')) {
      const name = token.slice(1, -1);
      params ??= functionParams(fn);
      if (params === null) {
        throw new Error(
          `${label}: {${name}} cannot name a destructured parameter; take it as a plain parameter.`,
        );
      }
      const index = params.indexOf(name);
      if (index < 0) throw new Error(`${label}: {${name}} names no parameter of the function`);
      if (literal) pieces.push(literal);
      literal = '';
      pieces.push({ name, index });
    } else literal += token;
  }
  if (literal) pieces.push(literal);
  return pieces;
}

function recording(): Recorder | null {
  const recorder = currentRecorder();
  if (!recorder) {
    warnOnce(
      'outside',
      'Given.js: a step outside any test records nothing (a module top level, or a promise that outlived its test).',
    );
    return null;
  }
  if (!recorder.scenario) {
    warnOnce(
      `no-scenario:${recorder.testId}`,
      `Given.js: test ${recorder.testId} is without scenario(…), so its steps record nothing.`,
    );
    return null;
  }
  return recorder;
}

const reads = new WeakMap<TemplateStringsArray, TemplateRead>();

function narration(
  strings: TemplateStringsArray | string,
  values: unknown[],
  recorder: Recorder,
  tag: (...args: never[]) => unknown,
): CapturedNarration {
  if (typeof strings === 'string')
    return { parts: [{ kind: 'literal', value: strings }], holes: false };
  if (values.length === 0) {
    return { parts: [{ kind: 'literal', value: strings[0] ?? '' }], holes: false };
  }
  let read = reads.get(strings);
  if (!read) {
    const site = captureCallSite(tag);
    read = site ? readTemplate(site, strings.raw) : { unread: 'no call site in the stack' };
    reads.set(strings, read);
  }
  if ('unread' in read) recorder.unread(read.unread);
  const shapes = 'holes' in read ? read.holes : [];
  const parts: CapturedPart[] = [];
  strings.forEach((literal, i) => {
    if (literal) parts.push({ kind: 'literal', value: literal });
    if (i < values.length) parts.push(holePart(values[i], shapes[i], recorder));
  });
  return { parts, holes: true };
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

/** A term ref, checked against the glossary when the plugin handed the workers one. */
function termPart(ref: TermRef, expression: string | null): CapturedPart {
  const raw = process.env.GIVEN_GLOSSARY;
  if (raw) {
    if (workerGlossary?.raw !== raw) {
      const options = JSON.parse(raw) as GlossaryOptions;
      workerGlossary = { raw, file: options.file, glossary: readGlossary(options, process.cwd()) };
    }
    if (!resolveName(workerGlossary.glossary, ref.name)) {
      throw new GivenError(
        `Given.js: ${expression ?? `term('${ref.name}')`} names no term of ${workerGlossary.file}.`,
      );
    }
  }
  return { kind: 'term', name: ref.name, display: ref.display, expression };
}

let workerGlossary: { raw: string; file: string; glossary: Glossary } | undefined;

function expressionOf(shape: HoleShape | undefined): string | null {
  if (!shape) return null;
  return shape.kind === 'phrase' ? shape.name : shape.text;
}
