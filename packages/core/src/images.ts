// How an image is named: by its hash while a run hands it over, and by a file of its hash and type
// beside the report.
import { createHash } from 'node:crypto';
import type { ImageType } from './schema.ts';

export interface ImageName {
  contentType: ImageType;
  /** Of the image's bytes, in lowercase hex. */
  sha256: string;
}

export interface Image extends ImageName {
  bytes: Uint8Array;
}

/** A run's images by hash, once it is over: undefined for one it does not hold. */
export type ImageSource = (sha256: string) => Uint8Array | undefined;

/** The folder of images beside `report.json`, as pytest-given names it. */
export const ATTACHMENTS = 'report.json.attachments';

export function hashOf(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The image's file, relative to the report: the `path` it is reported and written under. */
export function storedPath({ contentType, sha256 }: ImageName): string {
  return `${ATTACHMENTS}/${sha256}.${EXTENSIONS[contentType]}`;
}

/** Whether a file of the folder is named as `storedPath` names one: the cleanup deletes by it. */
export function isStoredName(name: string): boolean {
  return STORED_NAME.test(name);
}

const EXTENSIONS: Readonly<Record<ImageType, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

const STORED_NAME = new RegExp(`^[0-9a-f]{64}\\.(${Object.values(EXTENSIONS).join('|')})$`);
