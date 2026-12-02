import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPixelAnalysis } from '../client/src/mriAnalysis.js';

function mockCanvasDocument() {
  return {
    createElement() {
      let width = 0;
      let height = 0;
      const context = {
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
        putImageData() {},
      };
      return {
        get width() { return width; }, set width(value) { width = value; },
        get height() { return height; }, set height(value) { height = value; },
        getContext() { return context; },
        toDataURL(type) { return `data:${type};base64,dGVzdA==`; },
      };
    },
  };
}

test('pixel analysis reports exact median absolute deviation and full-frame Otsu proportion', () => {
  const originalDocument = globalThis.document;
  globalThis.document = mockCanvasDocument();
  try {
    const pixels = new Uint8ClampedArray([
      10, 10, 10, 255,
      20, 20, 20, 255,
      30, 30, 30, 255,
      40, 40, 40, 255,
    ]);
    const result = buildPixelAnalysis({ width: 2, height: 2, data: pixels }, 2, 2, 'test.png');
    assert.equal(result.metrics.pixelCount, 4);
    assert.equal(result.metrics.meanIntensity, 25);
    assert.equal(result.advanced.intensity.p50, 20);
    assert.equal(result.advanced.intensity.medianAbsoluteDeviation, 10);
    assert.equal(result.metrics.highIntensityArea, 75);
    assert.equal(result.advanced.segmentationProxy.pixelsAtOrAboveThresholdPercent, 75);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});
