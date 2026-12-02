import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTechnicalAssessment } from '../client/src/mriAnalysis.js';

const base = {
  metrics: {
    sourceWidth: 512, sourceHeight: 512, processedWidth: 512, processedHeight: 512,
    meanIntensity: 116.2, intensityDeviation: 42.1, dynamicRange: 132,
    entropy: 6.42, highIntensityArea: 48.5, symmetryIndex: 81.2,
  },
  advanced: {
    intensity: { p05: 31, p95: 163 },
    contrast: { nearBlackPercent: 12, nearWhitePercent: 1.1 },
    texture: { edgePixelPercent: 18.2 },
    quadrantStats: [
      { label: 'Upper-left', mean: 70 }, { label: 'Upper-right', mean: 90 },
      { label: 'Lower-left', mean: 100 }, { label: 'Lower-right', mean: 130 },
    ],
    dicom: null,
  },
  sourceType: 'Raster image',
};

test('technical assessment reports measurements and never invents a disease diagnosis', () => {
  const assessment = buildTechnicalAssessment(base);
  assert.equal(assessment.assessmentType, 'Calculated frame findings (non-diagnostic)');
  assert.ok(assessment.calculatedFindings.length >= 7);
  assert.ok(assessment.calculatedFindings.some((finding) => finding.code === 'intensity-distribution'));
  assert.ok(assessment.calculatedFindings.some((finding) => finding.code === 'display-quadrants'));
  assert.match(assessment.calculatedImpression, /do not establish or exclude a disease/i);
  assert.equal(assessment.status, 'no_configured_flags');
  assert.equal(assessment.clinicalDiagnosis.status, 'not_generated');
  assert.deepEqual(assessment.clinicalDiagnosis.predictions, []);
  assert.match(assessment.summary, /does not mean the MRI is normal/i);
  assert.ok(assessment.values.some(([label]) => label === 'Mean grayscale intensity'));
});

test('technical assessment calculates transparent display warnings from pixel metrics', () => {
  const assessment = buildTechnicalAssessment({
    ...base,
    metrics: { ...base.metrics, sourceWidth: 180, sourceHeight: 180, dynamicRange: 22, intensityDeviation: 5.2 },
    advanced: { ...base.advanced, contrast: { nearBlackPercent: 72, nearWhitePercent: 11 } },
  });
  const codes = assessment.warnings.map((warning) => warning.code);
  assert.deepEqual(codes, ['small-source', 'narrow-range', 'dark-background', 'near-white', 'low-variation']);
  assert.equal(assessment.status, 'technical_review_flags');
  assert.match(assessment.summary, /do not indicate a disease/i);
  assert.equal(assessment.clinicalDiagnosis.predictions.length, 0);
  assert.equal(assessment.clinicalDiagnosis.status, 'not_generated');
});

test('assessment discloses that only frame one is covered for multi-frame DICOM input', () => {
  const assessment = buildTechnicalAssessment({
    ...base,
    sourceType: 'DICOM',
    advanced: { ...base.advanced, dicom: { frameCount: 30 } },
  });
  assert.ok(assessment.limitations.some((item) => /30 frames.*frame 1 only/i.test(item)));
});
