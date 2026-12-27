// One test's or block's recording: its steps and their attachments, in the stages of its run.
import {
  type CallSite,
  type CapturedAttachment,
  type CapturedCase,
  type CapturedNarration,
  type CapturedStep,
  narrationText,
} from '../capture.ts';
import { GivenError } from '../errors.ts';
import type { Phase } from '../schema.ts';

export interface TestIdentity {
  testId: string;
  /** How messages name the test: its describe titles and its own title. */
  name: string;
  scenario: boolean;
  row: Record<string, unknown> | null;
}

export class Recorder {
  readonly testId: string;
  readonly name: string;
  readonly scenario: boolean;
  readonly row: Record<string, unknown> | null;
  private readonly steps: CapturedStep[] = [];
  private readonly unreadSites: string[] = [];
  private stage: Stage = 'setup';
  readonly kind: Kind;
  private readonly leads: CapturedCase[];

  constructor(identity: TestIdentity, kind: Kind, leads: CapturedCase[] = []) {
    this.testId = identity.testId;
    this.name = identity.name;
    this.scenario = identity.scenario;
    this.row = identity.row;
    this.kind = kind;
    this.leads = leads;
  }

  recordedAny(): boolean {
    return this.steps.length > 0;
  }

  enter(stage: Stage): void {
    this.stage = stage;
  }

  openLine(phase: Phase, narration: CapturedNarration, site: CallSite | null = null): void {
    this.checkStage(phase, narration);
    const step: CapturedStep = { phase, narration, attachments: [] };
    if (site) step.site = site;
    this.steps.push(step);
  }

  attach(attachment: CapturedAttachment): void {
    if (this.stage === 'teardown') throw this.tooLate('attach()', 'Attach in the test body.');
    const open = this.steps.at(-1);
    if (!open)
      throw new GivenError(
        'attach() needs an open step: call it after a Given, When or Then line.',
      );
    open.attachments.push(attachment);
  }

  unread(reason: string): void {
    if (!this.unreadSites.includes(reason)) this.unreadSites.push(reason);
  }

  finish(): CapturedCase | null {
    if (!this.scenario) return null;
    const leads = [...this.leads, { steps: this.steps, unread: this.unreadSites }];
    return {
      steps: leads.flatMap((lead) => lead.steps),
      unread: [...new Set(leads.flatMap((lead) => lead.unread))],
    };
  }

  private checkStage(phase: Phase, narration: CapturedNarration): void {
    if (this.stage === 'teardown') {
      throw this.tooLate(
        `a step ("${narrationText(narration)}")`,
        'Narrate setup in a before hook and the rest in the test body.',
      );
    }
    if (this.stage === 'setup' && phase !== 'given') {
      const hook = this.kind === 'block' ? 'beforeAll' : 'beforeEach';
      throw new GivenError(
        `a ${phase} step before the test body ("${narrationText(narration)}"), in a ${hook} hook. Setup narrates given steps only: Given\`…\`.`,
      );
    }
  }

  private tooLate(subject: string, advice: string): GivenError {
    const when =
      this.kind === 'block'
        ? 'in an afterAll hook, or from a promise that outlived its test'
        : `after the test body, ${TEARDOWN}`;
    return new GivenError(`${subject} ${when}. ${advice}`);
  }
}

/** Before the body only given steps record; after it nothing does. */
type Stage = 'setup' | 'body' | 'teardown';

/**
 * A test records its own steps; a block records its beforeAll steps, which lead its tests; a test
 * that a concurrent one interrupted records nothing, and says nothing about it.
 */
type Kind = 'test' | 'block' | 'dropped';

const TEARDOWN =
  "in an afterEach hook, an onTestFinished callback, a cleanup or a fixture's teardown";
