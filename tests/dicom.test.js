import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDicom } from '../client/src/mriAnalysis.js';

function tag(group, element, vr, value) {
  const data = Buffer.isBuffer(value) ? value : Buffer.from(value, 'ascii');
  const evenData = data.length % 2 ? Buffer.concat([data, Buffer.from(vr === 'UI' ? [0] : [0x20])]) : data;
  const header = Buffer.alloc(8);
  header.writeUInt16LE(group, 0);
  header.writeUInt16LE(element, 2);
  header.write(vr, 4, 2, 'ascii');
  header.writeUInt16LE(evenData.length, 6);
  return Buffer.concat([header, evenData]);
}

function us(group, element, value) {
  const data = Buffer.alloc(2);
  data.writeUInt16LE(value, 0);
  return tag(group, element, 'US', data);
}

function pixelData(words) {
  const data = Buffer.alloc(words.length * 2);
  words.forEach((word, index) => data.writeUInt16LE(word, index * 2));
  const header = Buffer.alloc(12);
  header.writeUInt16LE(0x7fe0, 0);
  header.writeUInt16LE(0x0010, 2);
  header.write('OW', 4, 2, 'ascii');
  header.writeUInt32LE(data.length, 8);
  return Buffer.concat([header, data]);
}

function makeDicom({ transferSyntax = '1.2.840.10008.1.2.1', words = [0, 8188, 8192, 16380], windowWidth = '1' } = {}) {
  const preamble = Buffer.alloc(128);
  const marker = Buffer.from('DICM');
  const meta = tag(0x0002, 0x0010, 'UI', Buffer.from(transferSyntax, 'ascii'));
  const dataset = Buffer.concat([
    us(0x0028, 0x0002, 1),
    tag(0x0028, 0x0004, 'CS', 'MONOCHROME2'),
    us(0x0028, 0x0010, 2),
    us(0x0028, 0x0011, 2),
    us(0x0028, 0x0100, 16),
    us(0x0028, 0x0101, 12),
    us(0x0028, 0x0102, 13),
    us(0x0028, 0x0103, 1),
    tag(0x0028, 0x1050, 'DS', '0'),
    tag(0x0028, 0x1051, 'DS', windowWidth),
    pixelData(words),
  ]);
  const bytes = Buffer.concat([preamble, marker, meta, dataset]);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

test('DICOM decoder extracts signed pixels using the declared High Bit', () => {
  const parsed = parseDicom(makeDicom());
  assert.equal(parsed.width, 2);
  assert.equal(parsed.height, 2);
  assert.equal(parsed.metadata.bitsStored, 12);
  assert.equal(parsed.metadata.highBit, 13);
  assert.equal(parsed.metadata.pixelMinimum, -2048);
  assert.equal(parsed.metadata.pixelMaximum, 2047);
  assert.deepEqual([...parsed.pixels.filter((_, index) => index % 4 === 0)], [255, 255, 0, 0]);
  assert.match(parsed.metadata.windowing, /width-1 threshold/);
});

test('DICOM decoder rejects compressed transfer syntaxes instead of misreading them', () => {
  assert.throws(() => parseDicom(makeDicom({ transferSyntax: '1.2.840.10008.1.2.4.50' })), /Unsupported DICOM transfer syntax/);
});
