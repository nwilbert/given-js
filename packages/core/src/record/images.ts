// The images a worker records: read when attach(…) is called, and kept beside the recording, which
// only names them, until the adapter has handed them over.
import { isAnyArrayBuffer, isUint8Array } from 'node:util/types';
import type { CapturedAttachment, CapturedCase } from '../capture.ts';
import { GivenError, invariant } from '../errors.ts';
import { hashOf, type Image } from '../images.ts';
import { allSteps, type ImageType } from '../schema.ts';
import { shared } from '../shared.ts';

/** The image `content` is, or null for text and JSON. Refuses what is neither. */
export function readImage(
  label: string,
  content: unknown,
  contentType: ImageType | undefined,
): Image | null {
  const cannot = `cannot attach '${label}'`;
  if (BLOBS.has(Object.prototype.toString.call(content))) {
    throw new GivenError(
      `${cannot}: attach returns nothing to await, so it cannot read a Blob. Pass await blob.arrayBuffer().`,
    );
  }
  if (isPromiseLike(content)) {
    throw new GivenError(
      `${cannot}: it is a promise. Await it first: attach('${label}', await …).`,
    );
  }
  const bytes = bytesOf(content, contentType);
  if (!bytes) {
    if (contentType === undefined) return null;
    throw new GivenError(
      `${cannot} with contentType '${contentType}': contentType names the image format of bytes, and a string can only be '${SVG}'. Leave it out for text and JSON.`,
    );
  }
  if (bytes.length === 0) throw new GivenError(`${cannot}: it is empty, so it holds no image.`);
  const signed = signedType(bytes);
  if (contentType !== undefined && contentType !== (signed ?? SVG)) {
    const found = signed ? `the signature of ${signed}` : 'no known image signature';
    throw new GivenError(
      `${cannot} with contentType '${contentType}': its bytes have ${found}. An SVG is the one image without a signature; leave contentType out for any other.`,
    );
  }
  const type = signed ?? contentType;
  if (!type) {
    throw new GivenError(
      `${cannot}: its bytes are no PNG, JPEG, GIF or WebP image. Pass { contentType: '${SVG}' } for an SVG, or the text to show instead, as a string.`,
    );
  }
  return { contentType: type, sha256: hashOf(bytes), bytes };
}

/** The attachment that names `image`, which this worker holds until it is released. */
export function imageAttachment(label: string, image: Image): CapturedAttachment {
  const attachment = { label, contentType: image.contentType, sha256: image.sha256 };
  held().set(attachment, image);
  return attachment;
}

/** The images a recording of this worker names, each once, without those released. */
export function imagesOf(recorded: CapturedCase | null): Image[] {
  const images = new Map<string, Image>();
  for (const attachment of namedIn(recorded)) {
    const image = held().get(attachment);
    invariant(image !== undefined, 'the worker holds the bytes of the images it recorded');
    if (image) images.set(image.sha256, image);
  }
  return [...images.values()];
}

/**
 * Frees the images `recorded` names, which are where the reporter finds them. The runner keeps the
 * recording itself, and a later test's shares the attachments of a beforeAll.
 */
export function releaseImages(recorded: CapturedCase | null): void {
  for (const attachment of namedIn(recorded)) held().set(attachment, null);
}

function namedIn(recorded: CapturedCase | null): CapturedAttachment[] {
  return allSteps(recorded?.steps ?? [])
    .flatMap((step) => step.attachments)
    .filter((attachment) => 'sha256' in attachment);
}

/** A copy of the image's bytes, since the test may use its buffer again. */
function bytesOf(content: unknown, contentType: string | undefined): Uint8Array | null {
  if (typeof content === 'string')
    return contentType === SVG ? new TextEncoder().encode(content) : null;
  // Not instanceof, which is false for the bytes of another realm, such as a vmThreads worker's.
  if (isUint8Array(content)) return new Uint8Array(content);
  if (isAnyArrayBuffer(content)) return new Uint8Array(new Uint8Array(content));
  return null;
}

function signedType(bytes: Uint8Array): ImageType | null {
  const head = Buffer.from(bytes.subarray(0, 12)).toString('latin1');
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (/^GIF8[79]a/.test(head)) return 'image/gif';
  if (/^RIFF[^]{4}WEBP/.test(head)) return 'image/webp';
  return null;
}

const SVG: ImageType = 'image/svg+xml';
const BLOBS = new Set(['[object Blob]', '[object File]']);

/** Each image by the attachment that names it: null once released. */
function held(): WeakMap<CapturedAttachment, Image | null> {
  return shared('given-js.images', () => new WeakMap());
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}
