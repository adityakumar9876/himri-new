import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportReview } from '../client/src/reportAnalysis.js';

test('report parser separates long inline headings and keeps source wording', () => {
  const input = 'MRI brain without contrast FINDINGS: No acute infarct, but a small chronic infarct is present. A 5 x 4 mm lesion is seen in the right temporal lobe. IMPRESSION: Lesion may represent a low-grade neoplasm.';
  const review = buildReportReview(input);
  const findings = review.parsedBlocks.find((block) => block.key === 'Findings');
  const impression = review.parsedBlocks.find((block) => block.key === 'Impression');
  assert.ok(findings, 'Findings section should be detected even when its heading and long text share a line');
  assert.ok(impression, 'Impression section should be detected inline');
  assert.match(findings.content, /No acute infarct, but a small chronic infarct is present/);
  assert.match(impression.content, /may represent a low-grade neoplasm/);
  assert.deepEqual(review.measurements.map((item) => item.value), ['5 x 4 mm']);
});

test('negation scope does not leak across a contrast clause', () => {
  const review = buildReportReview('FINDINGS:\nNo acute infarct, but a chronic infarct is present.');
  const infarcts = review.cueSentences.filter((item) => item.term.toLowerCase() === 'infarct');
  assert.equal(infarcts.length, 2);
  assert.match(infarcts[0].status, /Negated/);
  assert.equal(infarcts[1].status, 'Term present in text');
});

test('uncertainty is preserved as uncertainty and privacy patterns are counted', () => {
  const review = buildReportReview('IMPRESSION: A small lesion may represent a neoplasm. MRN: AB123456. Contact: test@example.com');
  const neoplasm = review.cueSentences.find((item) => item.term.toLowerCase() === 'neoplasm');
  assert.match(neoplasm.status, /uncertain/i);
  assert.equal(review.privacyReview.patterns.find((item) => item.label.startsWith('Email')).count, 1);
  assert.equal(review.privacyReview.patterns.find((item) => item.label.startsWith('MRN')).count, 1);
});

test('empty reports are rejected', () => {
  assert.throws(() => buildReportReview('   '), /Paste a report/);
});
