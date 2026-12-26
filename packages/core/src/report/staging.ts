// The folder where a run's images wait for its report, which record/staging.ts fills in the workers.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ImageSource } from '../images.ts';

/** The folder in the main process, once a run stages its images. */
export class Staging {
  private dir: string | null = null;

  /** Its path; made on the first call, and not in the project, where a killed run would leave it. */
  open(): string {
    this.dir ??= mkdtempSync(join(tmpdir(), 'given-images-'));
    return this.dir;
  }

  /** The images the runner carried, else those staged: a worker may fail to stage one. */
  source(carried: ImageSource): ImageSource {
    const { dir } = this;
    return (sha256) => carried(sha256) ?? (dir === null ? undefined : staged(join(dir, sha256)));
  }

  close(): void {
    const { dir } = this;
    this.dir = null;
    if (dir === null) return;
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      // Something holds a file there: no reason to fail a run whose report is written.
    }
  }
}

function staged(file: string): Uint8Array | undefined {
  return existsSync(file) ? readFileSync(file) : undefined;
}
