// How the images a worker records reach the reporter: in a folder it made for the run, or each as an
// attachment of its test, which a blob report carries as it does the recording.
import {
  type CapturedCase,
  type ImageSource,
  setEnv,
  stageImages,
  Staging,
} from '@given-js/core/adapter';
import type { TestInfo } from '@playwright/test';
import type { FullConfig, TestCase } from '@playwright/test/reporter';
import { RESERVED } from './recording.ts';

/** Reserved as the recording's name is, followed by the image's hash. */
const PREFIX = `${RESERVED}-image:`;

/** Where the reporter tells the workers of the folder. Unset, as in a run without it, they attach. */
const STAGING = 'GIVEN_STAGING';

/** In place of a folder's path: nothing will read the run's images. */
const UNREAD = 'none';

/** Where the images of a run are in the main process, which keeps every attachment until it ends. */
export class RunImages {
  private readonly staging = new Staging();

  /**
   * Playwright starts its workers later, and they inherit the environment. A blob has to carry the
   * images, and any other run that writes no report needs none.
   */
  start(config: FullConfig, output: string | null): void {
    if (config.reporter.some(([name]) => name === 'blob')) setEnv(STAGING, undefined);
    else setEnv(STAGING, config.shard || output === null ? UNREAD : this.staging.open());
  }

  /**
   * The images of a whole run: a worker fixture's steps show in every test that uses it, and only the
   * test that set it up hands their images over.
   */
  source(tests: TestCase[]): ImageSource {
    const attachments = tests
      .flatMap((test) => test.results)
      .flatMap((result) => result.attachments);
    const bodies = new Map(attachments.map(({ name, body }) => [name, body]));
    return this.staging.source((sha256) => bodies.get(PREFIX + sha256));
  }

  end(): void {
    setEnv(STAGING, undefined);
    this.staging.close();
  }
}

/** The attachments that carry the images `recorded` names, where the reporter asks for them. */
export function attachmentsOf(recorded: CapturedCase | null): TestInfo['attachments'] {
  const staging = process.env[STAGING];
  if (staging === UNREAD) return [];
  const images = stageImages(recorded, staging ?? null);
  return images.map(({ contentType, sha256, bytes }) => ({
    name: PREFIX + sha256,
    contentType,
    body: Buffer.from(bytes),
  }));
}
