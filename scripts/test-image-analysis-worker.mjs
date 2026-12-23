import fs from 'node:fs';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';

const workerPath = new URL('../public/image-analysis.worker.js', import.meta.url);
const source = fs.readFileSync(workerPath, 'utf8');
const messages = [];
const context = {
  performance,
  Math,
  Float32Array,
  Float64Array,
  Uint8Array,
  Uint8ClampedArray,
  Int32Array,
  Array,
  Number,
  postMessage(message) { messages.push(message); },
};
vm.createContext(context);
vm.runInContext(source, context, { filename: 'image-analysis.worker.js' });

const width = 64;
const height = 48;
const pixels = new Float32Array(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    pixels[i] = (x * 4) % 256;
    pixels[i + 1] = (y * 5) % 256;
    pixels[i + 2] = ((x + y) * 2) % 256;
    pixels[i + 3] = 255;
  }
}

context.onmessage({ data: {
  type: 'noiseCompare', width, height, buffer: pixels.slice().buffer,
  roi: { x: 8, y: 7, w: 40, h: 30 }, noiseLevel: 12,
  noiseType: 'gaussian', noiseVar: 144,
} });
const methods = messages.filter(m => m.type === 'methodDone');
assert.deepEqual(methods.map(m => m.method), ['Gaussian', 'Median', 'Bilateral', 'Wiener', 'Non-local Means']);
for (const result of methods) {
  assert.ok(result.buffer instanceof ArrayBuffer);
  assert.ok(Number.isFinite(result.metrics.mse));
  assert.ok(Number.isFinite(result.metrics.ssim));
  assert.ok(result.metrics.time >= 0);
}
assert.ok(messages.some(m => m.type === 'complete'));

// Known translation: use deterministic textured pixels so correlation has a unique peak.
const texture = new Float32Array(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    let z = (x * 73856093 ^ y * 19349663) >>> 0;
    z = (z ^ (z >>> 13)) * 1274126177 >>> 0;
    texture[i] = z & 255; texture[i + 1] = (z >>> 8) & 255; texture[i + 2] = (z >>> 16) & 255;
    texture[i + 3] = 255;
  }
}
const shifted = new Float32Array(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const sx = x - 3;
    const sy = y - 2;
    if (sx >= 0 && sy >= 0) {
      const si = (sy * width + sx) * 4;
      shifted[i] = texture[si]; shifted[i + 1] = texture[si + 1]; shifted[i + 2] = texture[si + 2];
    }
    shifted[i + 3] = 255;
  }
}
messages.length = 0;
context.onmessage({ data: {
  type: 'registration', width, height,
  aBuffer: texture.slice().buffer, bBuffer: shifted.buffer,
  roi: { x: 8, y: 7, w: 40, h: 30 }, maxShift: 8,
} });
const registration = messages.find(m => m.type === 'registrationDone');
assert.ok(registration, 'registration result returned');
assert.equal(registration.dx, 3);
assert.equal(registration.dy, 2);

// A larger odd translation exercises the coarse-to-fine displacement search.
const largeShift = new Float32Array(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4, sx = x - 11, sy = y + 5;
    if (sx >= 0 && sy < height) {
      const si = (sy * width + sx) * 4;
      largeShift[i] = texture[si]; largeShift[i + 1] = texture[si + 1]; largeShift[i + 2] = texture[si + 2];
    }
    largeShift[i + 3] = 255;
  }
}
messages.length = 0;
context.onmessage({ data: {
  type: 'registration', width, height, aBuffer: texture.slice().buffer, bBuffer: largeShift.buffer,
  roi: { x: 16, y: 8, w: 40, h: 32 }, maxShift: 16,
} });
const registrationLarge = messages.find(m => m.type === 'registrationDone');
assert.ok(registrationLarge, 'coarse-to-fine registration result returned');
assert.equal(registrationLarge.dx, 11);
assert.equal(registrationLarge.dy, -5);

// Segmentation and object component extraction return usable images/statistics.
messages.length = 0;
context.onmessage({ data: {
  type: 'segment', width, height, buffer: pixels.slice().buffer,
  roi: { x: 5, y: 5, w: 50, h: 35 }, mode: 'kmeans', k: 3,
} });
assert.ok(messages.find(m => m.type === 'segmentDone')?.buffer instanceof ArrayBuffer);


messages.length = 0;
context.onmessage({ data: {
  type: 'segment', width, height, buffer: pixels.slice().buffer,
  roi: { x: 5, y: 5, w: 50, h: 35 }, mode: 'bright', threshold: 180, minArea: 1,
} });
assert.ok(messages.find(m => m.type === 'segmentDone')?.buffer instanceof ArrayBuffer);
assert.ok(messages.find(m => m.type === 'objectMask')?.buffer instanceof ArrayBuffer);

messages.length = 0;
context.onmessage({ data: {
  type: 'colorView', width, height, buffer: pixels.slice().buffer,
  roi: { x: 5, y: 5, w: 50, h: 35 }, space: 'Lab', channel: 'a*',
} });
assert.ok(messages.find(m => m.type === 'colorDone')?.buffer instanceof ArrayBuffer);

console.log('Image Analysis Worker tests passed: five denoisers + metrics, translation registration, and K-means segmentation.');
