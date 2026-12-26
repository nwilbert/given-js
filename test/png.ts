/** The least attach(…) takes as a PNG, since it reads the signature alone, and its hash. */
export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const PNG_SHA256 = '4c4b6a3be1314ab86138bef4314dde022e600960d8689a2c8f8631802d20dab6';

/** A PNG to attach(…) that differs from others by its text. */
export function png(text: string): Buffer {
  return Buffer.concat([PNG, Buffer.from(text)]);
}
