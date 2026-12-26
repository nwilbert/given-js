import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, test } from 'vitest';
import type { CapturedCase } from '../src/capture.ts';
import { GivenError } from '../src/errors.ts';
import { hashOf, type Image, storedPath } from '../src/images.ts';
import { imagesOf, releaseImages } from '../src/record/images.ts';
import { enterBody, startTest } from '../src/record/running.ts';
import { attach, Given, Then } from '../src/record/steps.ts';
import type { ImageType } from '../src/schema.ts';
import { PNG, PNG_SHA256 } from '../../../test/png.ts';
import { finishCurrent, record } from './recorder-support.ts';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';

/** The images of a step that attaches `content`. */
function attached(content: unknown, contentType?: ImageType): Image[] {
  const recorded = record(() => {
    Then`the cart`;
    attach('Cart', content, contentType ? { contentType } : {});
  });
  return imagesOf(recorded);
}

afterEach(() => {
  finishCurrent();
});

describe('what attach takes as an image', () => {
  test.for<[ImageType, string, number[]]>([
    ['image/png', 'png', [...PNG]],
    ['image/jpeg', 'jpg', [0xff, 0xd8, 0xff, 0xe0]],
    ['image/gif', 'gif', [...Buffer.from('GIF89a')]],
    ['image/gif', 'gif', [...Buffer.from('GIF87a')]],
    ['image/webp', 'webp', [...Buffer.from('RIFF\0\0\0\0WEBPVP8 ')]],
  ])('the signature tells %s', ([contentType, extension, bytes]) => {
    const [image] = attached(new Uint8Array(bytes));
    if (!image) throw new Error('no image');
    expect(image.contentType).toBe(contentType);
    expect(storedPath(image)).toBe(`report.json.attachments/${image.sha256}.${extension}`);
    // Naming the format it has is fine.
    expect(attached(new Uint8Array(bytes), contentType)).toHaveLength(1);
  });

  test('the recording names an image by its hash and holds no bytes', () => {
    const recorded = record(() => {
      Then`the cart`;
      attach('Cart', PNG);
    });
    expect(recorded.steps[0]?.attachments).toEqual([
      { label: 'Cart', contentType: 'image/png', sha256: PNG_SHA256 },
    ]);
  });

  test.for<[string, () => unknown]>([
    ['a Buffer', () => PNG],
    ['a Uint8Array', () => new Uint8Array(PNG)],
    ['an ArrayBuffer', () => new Uint8Array(PNG).buffer],
    ['a view of part of a buffer', () => new Uint8Array([0, ...PNG, 0]).subarray(1, 9)],
    // As under vmThreads or jsdom, whose Uint8Array is not this one.
    [
      'bytes of another realm',
      () => runInNewContext('new Uint8Array(bytes)', { bytes: [...PNG] }) as unknown,
    ],
    [
      'an ArrayBuffer of another realm',
      () => runInNewContext('new Uint8Array(bytes).buffer', { bytes: [...PNG] }) as unknown,
    ],
  ])('%s is one', ([, content]) => {
    expect(attached(content()).map((image) => image.sha256)).toEqual([PNG_SHA256]);
  });

  test('it is the image it was when attached, whatever becomes of the buffer', () => {
    const bytes = new Uint8Array(PNG);
    const recorded = record(() => {
      Then`the cart`;
      attach('Cart', bytes);
      bytes.fill(0);
    });
    const [image] = imagesOf(recorded);
    expect(image?.sha256).toBe(PNG_SHA256);
    expect([...(image?.bytes ?? [])]).toEqual([...PNG]);
  });

  test('an SVG is one that says so, as text or as bytes', () => {
    const [fromText] = attached(SVG, 'image/svg+xml');
    const [fromBytes] = attached(Buffer.from(SVG), 'image/svg+xml');
    expect(fromText).toEqual(fromBytes);
    expect(fromText?.contentType).toBe('image/svg+xml');
    // Text all the same without it.
    expect(attached(SVG)).toEqual([]);
  });
});

describe('what attach refuses', () => {
  const typed =
    "contentType names the image format of bytes, and a string can only be 'image/svg+xml'";
  test.for<[string, unknown, string | undefined, string]>([
    [
      'bytes of no known format',
      Buffer.from('plain'),
      undefined,
      "cannot attach 'Cart': its bytes are no PNG, JPEG, GIF or WebP image. Pass { contentType: 'image/svg+xml' } for an SVG, or the text to show instead, as a string.",
    ],
    [
      'no bytes at all',
      new Uint8Array(),
      undefined,
      "cannot attach 'Cart': it is empty, so it holds no image.",
    ],
    [
      'an empty SVG',
      '',
      'image/svg+xml',
      "cannot attach 'Cart': it is empty, so it holds no image.",
    ],
    [
      'a type its signature contradicts',
      Buffer.from('GIF89a'),
      'image/png',
      "cannot attach 'Cart' with contentType 'image/png': its bytes have the signature of image/gif. An SVG is the one image without a signature; leave contentType out for any other.",
    ],
    [
      'an SVG whose bytes are a PNG',
      PNG,
      'image/svg+xml',
      "cannot attach 'Cart' with contentType 'image/svg+xml': its bytes have the signature of image/png. An SVG is the one image without a signature; leave contentType out for any other.",
    ],
    [
      'a type for bytes without a signature',
      Buffer.from('plain'),
      'image/png',
      "cannot attach 'Cart' with contentType 'image/png': its bytes have no known image signature. An SVG is the one image without a signature; leave contentType out for any other.",
    ],
    [
      'a string as a PNG',
      'plain',
      'image/png',
      `cannot attach 'Cart' with contentType 'image/png': ${typed}. Leave it out for text and JSON.`,
    ],
    [
      'an object with a type',
      { cups: 1 },
      'image/svg+xml',
      `cannot attach 'Cart' with contentType 'image/svg+xml': ${typed}. Leave it out for text and JSON.`,
    ],
    [
      'a Blob',
      new Blob([new Uint8Array(PNG)]),
      undefined,
      "cannot attach 'Cart': attach returns nothing to await, so it cannot read a Blob. Pass await blob.arrayBuffer().",
    ],
    [
      'a File, a Blob too',
      new File([SVG], 'plan.svg'),
      'image/svg+xml',
      "cannot attach 'Cart': attach returns nothing to await, so it cannot read a Blob. Pass await blob.arrayBuffer().",
    ],
    [
      'a promise, such as page.screenshot() without await',
      Promise.resolve(PNG),
      undefined,
      "cannot attach 'Cart': it is a promise. Await it first: attach('Cart', await …).",
    ],
  ])('%s', ([, content, contentType, message]) => {
    const attempt = () => {
      attach('Cart', content, { contentType: contentType as ImageType });
    };
    startTest({ testId: 'images', name: 'images', scenario: true, row: null });
    enterBody();
    Then`the cart`;
    expect(attempt).toThrow(GivenError);
    expect(attempt).toThrow(message);
    finishCurrent();
    // Where nothing records too, so a mistake shows without scenario(…).
    expect(attempt).toThrow(message);
  });
});

describe('the images of a recording', () => {
  test('lists each once, a helper’s and a nested one’s included', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff]);
    const grind = Given.helper('ground beans', () => {
      Given`a grinder`;
      attach('Grinder', jpeg);
    });
    const recorded = record(() => {
      Given`a kitchen`;
      attach('Kitchen', PNG);
      attach('State', { cups: 1 });
      grind();
      Then`it is unchanged`;
      attach('Kitchen', PNG);
    });
    expect(imagesOf(recorded).map((image) => image.sha256)).toEqual([PNG_SHA256, hashOf(jpeg)]);
    expect(imagesOf(null)).toEqual([]);
  });

  test('are listed no more once released, by a recording that shares one either', () => {
    const recorded = record(() => {
      Then`the cart`;
      attach('Cart', PNG);
      attach('Copy', PNG);
    });
    const later = record(() => {
      Then`the till`;
      attach('Till', Buffer.from('GIF89a'));
    });
    const sharing = { ...later, steps: [...recorded.steps, ...later.steps] };
    releaseImages(recorded);
    expect(imagesOf(recorded)).toEqual([]);
    expect(imagesOf(sharing).map((image) => image.contentType)).toEqual(['image/gif']);
  });

  test('stay with what a serialized recording cannot carry', () => {
    const recorded = record(() => {
      Then`the cart`;
      attach('Cart', PNG);
    });
    expect(() => imagesOf(JSON.parse(JSON.stringify(recorded)) as CapturedCase)).toThrow(
      'the worker holds the bytes',
    );
  });
});
