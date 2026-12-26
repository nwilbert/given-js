// How the images a worker records reach the reporter, which writes them beside the report.
import {
  type CapturedCase,
  type Image,
  type ImageSource,
  releaseImages,
  stageImages,
  Staging,
} from '@given-js/core/adapter';
import type { TestModule, Vitest } from 'vitest/node';
import type { GivenResult, ImageRoute } from './meta.ts';

/** The parts of Vitest's config that say what becomes of a run. */
type RunConfig = Pick<Vitest['config'], 'reporters'> &
  Partial<Pick<Vitest['config'], 'mergeReports' | 'shard'>>;

/**
 * Where the images of a reporter's runs are in the main process. Vitest starts a run before it awaits
 * one that still goes on, whose workers then take the new run's route: so all share one folder, which
 * goes with the last of them.
 */
export class RunImages {
  private readonly staging = new Staging();
  private running = 0;

  /**
   * A run starts: the route its workers take. A folder of the main process's, for a run that writes a
   * report. A blob is merged later, often on another machine, and holds only the metadata: with or
   * without an output here, since the merge alone may have one. Any other run needs none.
   */
  start(config: RunConfig, output: string | null): ImageRoute {
    this.running++;
    if (config.mergeReports) return null;
    if (config.reporters.some((r) => Array.isArray(r) && r[0] === 'blob')) return 'metadata';
    return config.shard || output === null ? null : { dir: this.staging.open() };
  }

  /**
   * The metadata counts whatever the route: a merge started through Vitest's API looks like any other
   * run until its tests are in.
   */
  source(modules: readonly TestModule[]): ImageSource {
    const carried: Record<string, string> = {};
    for (const module of modules) {
      for (const test of module.children.allTests()) {
        Object.assign(carried, test.meta().givenResult?.images);
      }
    }
    return this.staging.source((sha256) => {
      const base64 = carried[sha256];
      return base64 === undefined ? undefined : Buffer.from(base64, 'base64');
    });
  }

  end(): void {
    this.running--;
    if (this.running === 0) this.staging.close();
  }
}

/**
 * Hands an attempt's images over by `route`: what its result carries of them. Any others are freed, as
 * the worker needs them no more. Tests that share one, such as a beforeAll's, each carry it, since
 * any may run alone; a blob writes equal strings once.
 */
export function handOver(
  recorded: CapturedCase | null,
  route: ImageRoute,
): Pick<GivenResult, 'images'> {
  if (route === null) {
    releaseImages(recorded);
    return {};
  }
  const images = stageImages(recorded, route === 'metadata' ? null : route.dir);
  if (images.length === 0) return {};
  return { images: Object.fromEntries(images.map((image) => [image.sha256, base64Of(image)])) };
}

/** One string for all the tests that share an image, whose metadata keeps it until the file ends. */
function base64Of(image: Image): string {
  const known = encoded.get(image);
  if (known !== undefined) return known;
  const base64 = Buffer.from(image.bytes).toString('base64');
  encoded.set(image, base64);
  return base64;
}

const encoded = new WeakMap<Image, string>();
