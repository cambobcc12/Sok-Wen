import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findAlphaBoundingBox,
  floodFillRemoveBackground,
  sampleCornerColor,
} from './imageBgRemove';

function makeSolidBuffer(width: number, height: number, r: number, g: number, b: number, a = 255) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
  return data;
}

function setPx(data: Uint8ClampedArray, width: number, x: number, y: number, r: number, g: number, b: number, a = 255) {
  const i = (y * width + x) * 4;
  data[i] = r;
  data[i + 1] = g;
  data[i + 2] = b;
  data[i + 3] = a;
}

test('floodFillRemoveBackground strips outer white while keeping interior white highlight intact', () => {
  const w = 10;
  const h = 10;
  const data = makeSolidBuffer(w, h, 255, 255, 255, 255);

  // Draw a closed dark-red card frame from (2,2) to (7,7) with a pure white sparkle at (4,4)
  for (let y = 2; y <= 7; y += 1) {
    for (let x = 2; x <= 7; x += 1) {
      setPx(data, w, x, y, 200, 20, 40, 255);
    }
  }
  setPx(data, w, 4, 4, 255, 255, 255, 255);

  const corner = sampleCornerColor(data, w, h);
  assert.deepEqual(corner, [255, 255, 255]);

  floodFillRemoveBackground(data, w, h, { tolerance: 38, feather: 12 });

  // Outer white corner must be transparent
  assert.equal(data[(0 * w + 0) * 4 + 3], 0);
  assert.equal(data[(1 * w + 5) * 4 + 3], 0);
  // Red border must stay opaque
  assert.equal(data[(2 * w + 2) * 4 + 3], 255);
  // Interior white highlight inside the card MUST stay opaque
  assert.equal(data[(4 * w + 4) * 4 + 3], 255);

  const box = findAlphaBoundingBox(data, w, h);
  assert.deepEqual(box, { x: 2, y: 2, width: 6, height: 6 });
});

test('floodFillRemoveBackground strips solid non-white colored background cleanly', () => {
  const w = 8;
  const h = 8;
  const data = makeSolidBuffer(w, h, 15, 23, 42, 255); // dark navy background
  // Bright gold gem in center (3..4, 3..4)
  for (let y = 3; y <= 4; y += 1) {
    for (let x = 3; x <= 4; x += 1) {
      setPx(data, w, x, y, 250, 204, 21, 255);
    }
  }

  floodFillRemoveBackground(data, w, h, { tolerance: 35, feather: 10 });

  assert.equal(data[3], 0); // top-left corner cleared
  assert.equal(data[(3 * w + 3) * 4 + 3], 255); // gold gem kept
  assert.deepEqual(findAlphaBoundingBox(data, w, h), { x: 3, y: 3, width: 2, height: 2 });
});
