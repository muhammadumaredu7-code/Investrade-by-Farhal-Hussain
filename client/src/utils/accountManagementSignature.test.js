import test from 'node:test';
import assert from 'node:assert/strict';

import { hasVisibleSignatureInk } from './accountManagementSignature.js';

const createBlankPage = (width, height) => {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = 255;
    pixels[index + 1] = 255;
    pixels[index + 2] = 255;
    pixels[index + 3] = 255;
  }
  return pixels;
};

test('rejects a blank signature box', () => {
  const width = 900;
  const height = 1273;
  assert.equal(hasVisibleSignatureInk(createBlankPage(width, height), width, height), false);
});

test('detects handwriting-like ink spread across the signature box', () => {
  const width = 900;
  const height = 1273;
  const pixels = createBlankPage(width, height);
  for (let x = 170; x < 730; x += 1) {
    const y = 400 + Math.round(Math.sin(x / 23) * 16);
    for (let stroke = -3; stroke <= 3; stroke += 1) {
      const offset = ((y + stroke) * width + x) * 4;
      pixels[offset] = 25;
      pixels[offset + 1] = 25;
      pixels[offset + 2] = 25;
    }
  }
  assert.equal(hasVisibleSignatureInk(pixels, width, height), true);
});
