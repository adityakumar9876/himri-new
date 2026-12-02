/*
 * HiMRI technical image-analysis engine
 * All image calculations run in the browser. The output is descriptive image
 * telemetry, not anatomical segmentation or clinical diagnosis.
 */

const MAX_DIMENSION = 1536;
const MAX_PIXELS = 4_000_000;
const LONG_VR = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'SV', 'UC', 'UN', 'UR', 'UT', 'UV']);

const round = (value, digits = 2) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null;

function percentileFromHistogram(histogram, count, fraction) {
  const target = Math.max(0, Math.ceil(count * fraction) - 1);
  let cumulative = 0;
  for (let i = 0; i < histogram.length; i += 1) {
    cumulative += histogram[i];
    if (cumulative > target) return i;
  }
  return 255;
}

function otsuThreshold(histogram, total) {
  let totalWeighted = 0;
  for (let i = 0; i < 256; i += 1) totalWeighted += i * histogram[i];
  let backgroundWeight = 0;
  let backgroundWeighted = 0;
  let bestVariance = -1;
  let threshold = 0;
  for (let i = 0; i < 256; i += 1) {
    backgroundWeight += histogram[i];
    if (!backgroundWeight) continue;
    const foregroundWeight = total - backgroundWeight;
    if (!foregroundWeight) break;
    backgroundWeighted += i * histogram[i];
    const meanBackground = backgroundWeighted / backgroundWeight;
    const meanForeground = (totalWeighted - backgroundWeighted) / foregroundWeight;
    const variance = backgroundWeight * foregroundWeight * (meanBackground - meanForeground) ** 2;
    if (variance > bestVariance) { bestVariance = variance; threshold = i; }
  }
  return threshold;
}

function parseAscii(view, offset, length) {
  const bytes = new Uint8Array(view.buffer, view.byteOffset + offset, length);
  return new TextDecoder('ascii').decode(bytes).replace(/[\0\s]+$/g, '').trim();
}

function readDicomElement(view, offset, explicitVr) {
  if (offset + 8 > view.byteLength) return null;
  const group = view.getUint16(offset, true);
  const element = view.getUint16(offset + 2, true);
  let headerLength = 8;
  let valueLength;
  let vr = '';
  if (explicitVr) {
    vr = parseAscii(view, offset + 4, 2);
    if (!/^[A-Z]{2}$/.test(vr)) return null;
    if (LONG_VR.has(vr)) {
      if (offset + 12 > view.byteLength) return null;
      headerLength = 12;
      valueLength = view.getUint32(offset + 8, true);
    } else {
      valueLength = view.getUint16(offset + 6, true);
    }
  } else {
    valueLength = view.getUint32(offset + 4, true);
  }
  if (valueLength === 0xffffffff || offset + headerLength + valueLength > view.byteLength) return null;
  return { group, element, vr, valueLength, valueOffset: offset + headerLength, nextOffset: offset + headerLength + valueLength };
}

function locateDicomElement(view, start, group, element, explicitVr) {
  // DICOM data elements are normally even-aligned. Scanning is intentionally
  // restricted to uncompressed little-endian transfer syntaxes.
  for (let offset = start; offset + 8 <= view.byteLength; offset += 2) {
    if (view.getUint16(offset, true) !== group || view.getUint16(offset + 2, true) !== element) continue;
    const candidate = readDicomElement(view, offset, explicitVr);
    if (candidate && candidate.group === group && candidate.element === element) return candidate;
  }
  return null;
}

function readDicomText(view, datasetOffset, explicitVr, group, element) {
  const tag = locateDicomElement(view, datasetOffset, group, element, explicitVr);
  return tag ? parseAscii(view, tag.valueOffset, tag.valueLength) : '';
}

function firstDicomNumber(value) {
  const raw = String(value ?? '').split('\\')[0].trim();
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseDicom(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 132 || parseAscii(view, 128, 4) !== 'DICM') {
    throw new Error('The file does not contain a Part 10 DICOM preamble. Try exporting a standard .dcm file from the scanner or PACS.');
  }

  let offset = 132;
  let transferSyntax = '1.2.840.10008.1.2.1';
  while (offset + 8 <= view.byteLength && view.getUint16(offset, true) === 0x0002) {
    const metaElement = readDicomElement(view, offset, true);
    if (!metaElement) throw new Error('The DICOM file metadata header is malformed.');
    if (metaElement.element === 0x0010) transferSyntax = parseAscii(view, metaElement.valueOffset, metaElement.valueLength);
    offset = metaElement.nextOffset;
  }
  const datasetOffset = offset;
  if (!['1.2.840.10008.1.2', '1.2.840.10008.1.2.1'].includes(transferSyntax)) {
    throw new Error(`Unsupported DICOM transfer syntax (${transferSyntax}). This build accepts only uncompressed Little Endian DICOM; JPEG/JPEG-LS/JPEG 2000 and other compressed syntaxes need a full DICOM decoder.`);
  }
  const explicitVr = transferSyntax !== '1.2.840.10008.1.2';
  const find = (group, element) => locateDicomElement(view, datasetOffset, group, element, explicitVr);
  const value = (group, element) => {
    const tag = find(group, element);
    return tag ? parseAscii(view, tag.valueOffset, tag.valueLength) : '';
  };
  const numeric = (group, element) => firstDicomNumber(value(group, element));
  const integer = (group, element, fallback = 0) => {
    const tag = find(group, element);
    if (!tag) return fallback;
    if (tag.valueLength === 2) return view.getUint16(tag.valueOffset, true);
    if (tag.valueLength === 4) return view.getUint32(tag.valueOffset, true);
    return numeric(group, element) ?? fallback;
  };

  const rows = integer(0x0028, 0x0010);
  const columns = integer(0x0028, 0x0011);
  const samplesPerPixel = integer(0x0028, 0x0002, 1);
  const bitsAllocated = integer(0x0028, 0x0100);
  const bitsStored = integer(0x0028, 0x0101, bitsAllocated);
  const highBit = integer(0x0028, 0x0102, bitsStored - 1);
  const pixelRepresentation = integer(0x0028, 0x0103, 0);
  const pixelData = find(0x7fe0, 0x0010);
  if (!rows || !columns || !pixelData) throw new Error('No supported pixel matrix was found in this DICOM file.');
  if (samplesPerPixel !== 1 || ![8, 16].includes(bitsAllocated)) {
    throw new Error('This build supports single-sample 8-bit or 16-bit grayscale DICOM images only.');
  }
  if (!Number.isInteger(bitsStored) || bitsStored < 1 || bitsStored > bitsAllocated || !Number.isInteger(highBit) || highBit >= bitsAllocated || highBit < bitsStored - 1) {
    throw new Error('The DICOM Bits Stored / High Bit attributes are inconsistent or unsupported.');
  }
  if (![0, 1].includes(pixelRepresentation)) {
    throw new Error('The DICOM Pixel Representation must be 0 (unsigned) or 1 (signed).');
  }
  if (rows * columns > MAX_PIXELS) throw new Error(`The DICOM frame contains ${rows * columns.toLocaleString()} pixels, above the ${MAX_PIXELS.toLocaleString()}-pixel browser limit.`);
  const frameCount = Math.max(1, Math.round(numeric(0x0028, 0x0008) || 1));
  const bytesPerPixel = bitsAllocated / 8;
  const frameBytes = rows * columns * bytesPerPixel;
  if (pixelData.valueLength < frameBytes) throw new Error('The first DICOM frame is incomplete or encapsulated. Use a full DICOM viewer for this file.');
  if (frameCount > 1 && pixelData.valueLength < frameBytes * frameCount) {
    throw new Error('The multi-frame DICOM pixel data is shorter than its declared frame count.');
  }

  const slope = numeric(0x0028, 0x1053) ?? 1;
  const intercept = numeric(0x0028, 0x1052) ?? 0;
  const windowCenter = numeric(0x0028, 0x1050);
  const windowWidth = numeric(0x0028, 0x1051);
  const voiLutFunction = (value(0x0028, 0x1056) || 'LINEAR').toUpperCase();
  const signed = pixelRepresentation === 1;
  const pixelPaddingValueTag = find(0x0028, 0x0120);
  const pixelPaddingRangeTag = find(0x0028, 0x0121);
  const readPixelPadding = (tag) => {
    if (!tag || tag.valueLength !== 2) return null;
    return signed ? view.getInt16(tag.valueOffset, true) : view.getUint16(tag.valueOffset, true);
  };
  const pixelPaddingValue = readPixelPadding(pixelPaddingValueTag);
  const pixelPaddingRangeLimit = readPixelPadding(pixelPaddingRangeTag);
  const monochrome1 = value(0x0028, 0x0004).toUpperCase() === 'MONOCHROME1';
  const rawValues = new Float64Array(rows * columns);
  let minimum = Infinity;
  let maximum = -Infinity;
  for (let i = 0; i < rawValues.length; i += 1) {
    const byteOffset = pixelData.valueOffset + i * bytesPerPixel;
    const storedWord = bitsAllocated === 8 ? view.getUint8(byteOffset) : view.getUint16(byteOffset, true);
    const lowBit = highBit - bitsStored + 1;
    const mask = (2 ** bitsStored) - 1;
    let raw = (storedWord >> lowBit) & mask;
    if (signed && (raw & (2 ** (bitsStored - 1)))) raw -= 2 ** bitsStored;
    const rescaled = raw * slope + intercept;
    rawValues[i] = rescaled;
    minimum = Math.min(minimum, rescaled);
    maximum = Math.max(maximum, rescaled);
  }

  let lower = minimum;
  let upper = maximum > minimum ? maximum : minimum + 1;
  const hasDicomWindow = Number.isFinite(windowCenter) && Number.isFinite(windowWidth) && windowWidth >= 1;
  if (hasDicomWindow && windowWidth > 1 && !['SIGMOID', 'LINEAR_EXACT'].includes(voiLutFunction)) {
    lower = windowCenter - 0.5 - (windowWidth - 1) / 2;
    upper = windowCenter - 0.5 + (windowWidth - 1) / 2;
  }
  const pixels = new Uint8ClampedArray(rows * columns * 4);
  for (let i = 0; i < rawValues.length; i += 1) {
    let scaled;
    if (hasDicomWindow && windowWidth === 1) scaled = rawValues[i] <= windowCenter - 0.5 ? 0 : 255;
    else if (hasDicomWindow && voiLutFunction === 'SIGMOID') scaled = 255 / (1 + Math.exp(-4 * (rawValues[i] - windowCenter) / windowWidth));
    else if (hasDicomWindow && voiLutFunction === 'LINEAR_EXACT') scaled = 255 * ((rawValues[i] - windowCenter) / windowWidth + 0.5);
    else scaled = 255 * (rawValues[i] - lower) / (upper - lower);
    scaled = Math.max(0, Math.min(255, Math.round(scaled)));
    const gray = monochrome1 ? 255 - scaled : scaled;
    const p = i * 4;
    pixels[p] = gray; pixels[p + 1] = gray; pixels[p + 2] = gray; pixels[p + 3] = 255;
  }

  const pixelSpacing = value(0x0028, 0x0030).split('\\').map(Number).filter(Number.isFinite);
  const imagePosition = value(0x0020, 0x0032).split('\\').map(Number).filter(Number.isFinite);
  const imageOrientation = value(0x0020, 0x0037).split('\\').map(Number).filter(Number.isFinite);
  const metadata = {
    sourceType: 'DICOM', transferSyntax, modality: value(0x0008, 0x0060) || 'Not present',
    seriesDescription: value(0x0008, 0x103e) || 'Not present', protocolName: value(0x0018, 0x1030) || 'Not present',
    sequenceName: value(0x0018, 0x0024) || 'Not present', scanningSequence: value(0x0018, 0x0020) || 'Not present',
    sequenceVariant: value(0x0018, 0x0021) || 'Not present', manufacturer: value(0x0008, 0x0070) || 'Not present',
    rows, columns, frameCount, analysedFrame: 1, bitsAllocated, bitsStored, highBit, pixelRepresentation: signed ? 'Signed' : 'Unsigned',
    photometricInterpretation: monochrome1 ? 'MONOCHROME1' : (value(0x0028, 0x0004) || 'MONOCHROME2'),
    pixelSpacing: pixelSpacing.length === 2 ? pixelSpacing.map((n) => round(n, 4)) : null,
    sliceThicknessMm: numeric(0x0018, 0x0050), spacingBetweenSlicesMm: numeric(0x0018, 0x0088),
    echoTimeMs: numeric(0x0018, 0x0081), repetitionTimeMs: numeric(0x0018, 0x0080), inversionTimeMs: numeric(0x0018, 0x0082),
    magneticFieldStrengthT: numeric(0x0018, 0x0087), flipAngleDegrees: numeric(0x0018, 0x1314),
    pixelSpacingMm: pixelSpacing.length === 2 ? pixelSpacing : null,
    imagePositionPatient: imagePosition.length === 3 ? imagePosition.map((n) => round(n, 3)) : null,
    imageOrientationPatient: imageOrientation.length === 6 ? imageOrientation.map((n) => round(n, 5)) : null,
    instanceNumber: numeric(0x0020, 0x0013), windowCenter, windowWidth, voiLutFunction: voiLutFunction || 'LINEAR', rescaleType: value(0x0028, 0x1054) || 'Not present', rescaleSlope: slope, rescaleIntercept: intercept,
    pixelPaddingValue, pixelPaddingRangeLimit, pixelPaddingIncludedInPixelStatistics: true,
    windowing: hasDicomWindow ? (windowWidth === 1 ? 'DICOM width-1 threshold applied' : `DICOM ${voiLutFunction} window centre/width applied`) : 'Observed pixel min/max applied',
    pixelMinimum: round(minimum, 3), pixelMaximum: round(maximum, 3),
  };
  return { width: columns, height: rows, pixels, metadata };
}

function loadRasterFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ image, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('The image could not be decoded. Use PNG, JPEG, or WebP.'));
    };
    image.src = objectUrl;
  });
}


/**
 * Build a deterministic, image-derived technical impression from measured values.
 * This deliberately does not infer disease, normality, or disease probabilities.
 * The configured thresholds are display-review prompts only, not clinical cut-offs.
 */
export function buildTechnicalAssessment({ metrics = {}, advanced = {}, sourceType = 'Image', flags = [] } = {}) {
  const intensity = advanced.intensity || {};
  const contrast = advanced.contrast || {};
  const texture = advanced.texture || {};
  const warnings = [];

  if (Number.isFinite(metrics.sourceWidth) && Number.isFinite(metrics.sourceHeight)
      && (metrics.sourceWidth < 256 || metrics.sourceHeight < 256)) {
    warnings.push({ code: 'small-source', label: 'Small source dimensions', detail: `Source is ${metrics.sourceWidth} × ${metrics.sourceHeight} pixels. Confirm the original diagnostic study.` });
  }
  if (Number.isFinite(metrics.dynamicRange) && metrics.dynamicRange < 35) {
    warnings.push({ code: 'narrow-range', label: 'Narrow displayed intensity range', detail: `The p05–p95 grayscale range is ${metrics.dynamicRange}/255. Display windowing or export settings may affect visibility.` });
  }
  if (Number.isFinite(contrast.nearBlackPercent) && contrast.nearBlackPercent > 60) {
    warnings.push({ code: 'dark-background', label: 'High near-black pixel proportion', detail: `${contrast.nearBlackPercent}% of all frame pixels are at intensity 0–2; background or unused canvas may contribute.` });
  }
  if (Number.isFinite(contrast.nearWhitePercent) && contrast.nearWhitePercent > 8) {
    warnings.push({ code: 'near-white', label: 'High near-white pixel proportion', detail: `${contrast.nearWhitePercent}% of all frame pixels are at intensity 253–255; check for clipping, labels, or overlays.` });
  }
  if (Number.isFinite(metrics.intensityDeviation) && metrics.intensityDeviation < 8) {
    warnings.push({ code: 'low-variation', label: 'Low grayscale variation', detail: `The whole-frame standard deviation is ${metrics.intensityDeviation}/255. The image may be blank, heavily windowed, or dominated by background.` });
  }

  const values = [
    ['Source image', `${metrics.sourceWidth ?? '—'} × ${metrics.sourceHeight ?? '—'} px`, 'Original image dimensions'],
    ['Processed frame', `${metrics.processedWidth ?? '—'} × ${metrics.processedHeight ?? '—'} px`, 'Dimensions used for the calculations'],
    ['Mean grayscale intensity', `${metrics.meanIntensity ?? '—'} / 255`, 'Whole-frame Rec. 709 grayscale mean'],
    ['Grayscale standard deviation', `${metrics.intensityDeviation ?? '—'} / 255`, 'Whole-frame intensity spread'],
    ['p05–p95 intensity range', `${intensity.p05 ?? '—'}–${intensity.p95 ?? '—'}`, '5th and 95th percentile intensity values'],
    ['Shannon entropy', `${metrics.entropy ?? '—'} bits/pixel`, 'Intensity histogram information measure'],
    ['Otsu above-threshold pixels', `${metrics.highIntensityArea ?? '—'}%`, 'Mathematical intensity class only; not abnormal tissue'],
    ['Display-space mirror similarity', `${metrics.symmetryIndex ?? '—'}%`, 'Pixel comparison across the image midline; not anatomical symmetry'],
    ['Sobel edge-pixel proportion', `${texture.edgePixelPercent ?? '—'}%`, 'Pixels meeting the configured gradient threshold'],
  ];

  const dicom = advanced.dicom || null;
  const findings = [];
  const metricValue = (value, suffix = '') => Number.isFinite(value) ? `${value}${suffix}` : 'not available';
  const dimensions = Number.isFinite(metrics.processedWidth) && Number.isFinite(metrics.processedHeight)
    ? `${metrics.processedWidth} × ${metrics.processedHeight} pixels (${Number(metrics.pixelCount || metrics.processedWidth * metrics.processedHeight).toLocaleString()} pixels)`
    : 'not available';
  findings.push({
    code: 'frame-size',
    label: 'Frame dimensions',
    value: dimensions,
    method: 'Decoded and processed image dimensions',
    observation: `The analysed frame contains ${dimensions}.`,
  });
  findings.push({
    code: 'intensity-distribution',
    label: 'Grayscale distribution',
    value: `mean ${metricValue(metrics.meanIntensity)}/255; SD ${metricValue(metrics.intensityDeviation)}/255; median ${metricValue(intensity.p50)}/255`,
    method: 'Rec. 709 grayscale conversion; whole-frame population standard deviation; histogram median',
    observation: `Whole-frame grayscale intensity: mean ${metricValue(metrics.meanIntensity)}/255, standard deviation ${metricValue(metrics.intensityDeviation)}/255, and median ${metricValue(intensity.p50)}/255.`,
  });
  findings.push({
    code: 'display-range',
    label: 'Displayed intensity range',
    value: `p05 ${metricValue(intensity.p05)} · p95 ${metricValue(intensity.p95)} · spread ${metricValue(metrics.dynamicRange)}/255`,
    method: '5th and 95th percentile of all grayscale pixels',
    observation: `The central 90% of displayed pixel intensities spans ${metricValue(metrics.dynamicRange)} grayscale levels (p05 ${metricValue(intensity.p05)} to p95 ${metricValue(intensity.p95)}).`,
  });
  findings.push({
    code: 'otsu-partition',
    label: 'Intensity threshold partition',
    value: `threshold ${metricValue(metrics.otsuThreshold)}/255 · ${metricValue(metrics.highIntensityArea, '%')} at/above threshold`,
    method: 'Otsu global threshold on the complete frame',
    observation: `Otsu thresholding separates ${metricValue(metrics.highIntensityArea, '%')} of frame pixels into the at-or-above-threshold class. This is a grayscale partition, not a lesion measurement.`,
  });
  findings.push({
    code: 'texture-proxy',
    label: 'Edge / texture proxy',
    value: `${metricValue(texture.edgePixelPercent, '%')} edge pixels · mean gradient ${metricValue(texture.meanGradientMagnitude)}`,
    method: 'Sobel gradient magnitude; edge threshold 20; display scale dependent',
    observation: `The configured Sobel calculation marks ${metricValue(texture.edgePixelPercent, '%')} of interior pixels as edge pixels. This value depends on image scaling, sequence, and windowing.`,
  });
  findings.push({
    code: 'clipping',
    label: 'Near-black / near-white pixels',
    value: `${metricValue(contrast.nearBlackPercent, '%')} near-black · ${metricValue(contrast.nearWhitePercent, '%')} near-white`,
    method: 'Near-black = intensity 0–2; near-white = intensity 253–255',
    observation: `${metricValue(contrast.nearBlackPercent, '%')} of pixels are near-black and ${metricValue(contrast.nearWhitePercent, '%')} are near-white; background, annotations, and clipping may contribute.`,
  });
  findings.push({
    code: 'display-symmetry',
    label: 'Display-space mirror similarity',
    value: metricValue(metrics.symmetryIndex, '%'),
    method: 'Mean pixel difference between mirrored display positions',
    observation: `Mirrored display positions have ${metricValue(metrics.symmetryIndex, '%')} pixel similarity. This is not anatomical symmetry and does not identify patient left or right.`,
  });
  if (Array.isArray(advanced.quadrantStats) && advanced.quadrantStats.length === 4 && advanced.quadrantStats.every((item) => Number.isFinite(item.mean))) {
    const sortedQuadrants = [...advanced.quadrantStats].sort((a, b) => a.mean - b.mean);
    const lowest = sortedQuadrants[0];
    const highest = sortedQuadrants[sortedQuadrants.length - 1];
    findings.push({
      code: 'display-quadrants',
      label: 'Display-quadrant intensity spread',
      value: `${lowest.label} ${lowest.mean}/255 to ${highest.label} ${highest.mean}/255 · difference ${round(highest.mean - lowest.mean)}`,
      method: 'Mean grayscale intensity in four equal screen-space quadrants',
      observation: `Among the four screen-space quadrants, ${lowest.label} has the lowest mean (${lowest.mean}/255) and ${highest.label} the highest (${highest.mean}/255), a difference of ${round(highest.mean - lowest.mean)}. These are not anatomical regions.`,
    });
  }
  const calculatedImpression = findings.map((finding) => finding.observation).join(' ')
    + ' These are calculated descriptions of the uploaded frame only; they do not establish or exclude a disease.';
  const limitations = [
    'All whole-frame measurements include background, borders, text labels, and image overlays. Brain extraction and anatomical segmentation are not performed.',
    'The Otsu mask separates grayscale intensity classes; it does not segment a tumour, infarct, haemorrhage, or other lesion.',
    'Display-space quadrants and mirror similarity do not identify patient laterality or anatomical structures.',
    'The current application has no trained and clinically validated brain-MRI diagnostic model. Disease labels and disease probabilities are therefore not generated.',
  ];
  if (dicom?.frameCount > 1) limitations.unshift(`This DICOM contains ${dicom.frameCount} frames; this analysis uses frame 1 only.`);
  if (!dicom) limitations.push('This upload is a raster image, so DICOM sequence, acquisition, and spatial metadata are unavailable.');

  const summary = warnings.length
    ? `${warnings.length} configured technical display check${warnings.length === 1 ? ' was' : 's were'} triggered. ${warnings.map((item) => item.label).join('; ')}. These flags describe the uploaded frame and do not indicate a disease.`
    : 'No configured technical display-warning threshold was crossed. This does not mean the MRI is normal and does not exclude any disease.';

  return {
    assessmentType: 'Calculated frame findings (non-diagnostic)',
    status: warnings.length ? 'technical_review_flags' : 'no_configured_flags',
    statusLabel: warnings.length ? `${warnings.length} technical review flag${warnings.length === 1 ? '' : 's'}` : 'No configured technical flags',
    summary,
    calculatedImpression,
    calculatedFindings: findings,
    warnings,
    values,
    clinicalDiagnosis: {
      status: 'not_generated',
      label: 'Clinical diagnosis not generated',
      explanation: 'No trained, externally validated brain-MRI diagnostic model is connected to this application. Pixel statistics and intensity thresholds cannot safely determine whether a tumour, stroke, haemorrhage, multiple sclerosis, or another disease is present.',
      predictions: [],
    },
    limitations,
    sourceType,
    sourceFlags: Array.isArray(flags) ? flags : [],
  };
}

export function buildPixelAnalysis(imageData, sourceWidth, sourceHeight, fileName, dicomMetadata = null) {
  const { width, height, data } = imageData;
  const count = width * height;
  if (!count || count > MAX_PIXELS) throw new Error('The decoded image exceeds the supported browser pixel limit.');
  const gray = new Uint8Array(count);
  const histogram = new Array(256).fill(0);
  let sum = 0;
  let sumSquares = 0;
  let blackCount = 0;
  let whiteCount = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const value = Math.max(0, Math.min(255, Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])));
    gray[p] = value;
    histogram[value] += 1;
    sum += value;
    sumSquares += value * value;
    if (value <= 2) blackCount += 1;
    if (value >= 253) whiteCount += 1;
  }
  const mean = sum / count;
  const variance = Math.max(0, sumSquares / count - mean * mean);
  const deviation = Math.sqrt(variance);
  let thirdMoment = 0;
  let fourthMoment = 0;
  let entropy = 0;
  for (let i = 0; i < 256; i += 1) {
    const frequency = histogram[i];
    if (frequency) {
      const probability = frequency / count;
      entropy -= probability * Math.log2(probability);
    }
  }
  for (let i = 0; i < count; i += 1) {
    const delta = gray[i] - mean;
    thirdMoment += delta ** 3;
    fourthMoment += delta ** 4;
  }
  const skewness = deviation ? thirdMoment / count / (deviation ** 3) : 0;
  const excessKurtosis = variance ? fourthMoment / count / (variance ** 2) - 3 : 0;
  const percentiles = {
    p01: percentileFromHistogram(histogram, count, 0.01),
    p05: percentileFromHistogram(histogram, count, 0.05),
    p25: percentileFromHistogram(histogram, count, 0.25),
    p50: percentileFromHistogram(histogram, count, 0.50),
    p75: percentileFromHistogram(histogram, count, 0.75),
    p95: percentileFromHistogram(histogram, count, 0.95),
    p99: percentileFromHistogram(histogram, count, 0.99),
  };
  const absoluteDeviationHistogram = new Array(256).fill(0);
  for (let i = 0; i < count; i += 1) absoluteDeviationHistogram[Math.abs(gray[i] - percentiles.p50)] += 1;
  const medianAbsoluteDeviation = percentileFromHistogram(absoluteDeviationHistogram, count, 0.5);
  const threshold = otsuThreshold(histogram, count);
  const highIntensityCount = histogram.reduce((total, frequency, value) => total + (value >= threshold ? frequency : 0), 0);
  const innerCount = Math.max(1, (width - 2) * (height - 2));
  let leftRightAbsoluteDifference = 0;
  let mirrorPairs = 0;
  let laplacianSum = 0;
  let laplacianSquares = 0;
  let gradientMagnitudeSum = 0;
  let edgeCount = 0;
  let gradientCount = 0;
  const orientationBins = new Array(8).fill(0);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const center = gray[index];
      if (x < Math.floor(width / 2)) {
        leftRightAbsoluteDifference += Math.abs(center - gray[y * width + (width - 1 - x)]);
        mirrorPairs += 1;
      }
      const laplacian = 4 * center - gray[index - 1] - gray[index + 1] - gray[index - width] - gray[index + width];
      laplacianSum += laplacian;
      laplacianSquares += laplacian * laplacian;
      const gx = -gray[index - width - 1] + gray[index - width + 1] - 2 * gray[index - 1] + 2 * gray[index + 1] - gray[index + width - 1] + gray[index + width + 1];
      const gy = -gray[index - width - 1] - 2 * gray[index - width] - gray[index - width + 1] + gray[index + width - 1] + 2 * gray[index + width] + gray[index + width + 1];
      const magnitude = Math.hypot(gx, gy) / 4;
      gradientMagnitudeSum += magnitude;
      if (magnitude >= 20) edgeCount += 1;
      const angle = (Math.atan2(gy, gx) + Math.PI) / (2 * Math.PI);
      orientationBins[Math.min(7, Math.floor(angle * 8))] += magnitude;
      gradientCount += 1;
    }
  }
  const laplaceMean = laplacianSum / innerCount;
  const laplacianVariance = Math.max(0, laplacianSquares / innerCount - laplaceMean ** 2);
  const regionStats = [];
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const x0 = Math.floor(column * width / 4);
      const x1 = Math.floor((column + 1) * width / 4);
      const y0 = Math.floor(row * height / 4);
      const y1 = Math.floor((row + 1) * height / 4);
      let regionSum = 0;
      let regionSquares = 0;
      let regionHigh = 0;
      let regionPixels = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const pixel = gray[y * width + x];
          regionSum += pixel;
          regionSquares += pixel * pixel;
          if (pixel >= threshold) regionHigh += 1;
          regionPixels += 1;
        }
      }
      const regionMean = regionSum / Math.max(1, regionPixels);
      regionStats.push({ row: row + 1, column: column + 1, mean: round(regionMean), standardDeviation: round(Math.sqrt(Math.max(0, regionSquares / Math.max(1, regionPixels) - regionMean ** 2))), aboveOtsuPercent: round(regionHigh / Math.max(1, regionPixels) * 100), pixelCount: regionPixels });
    }
  }
  const quadrantStats = ['Upper-left', 'Upper-right', 'Lower-left', 'Lower-right'].map((label, index) => {
    const xStart = index % 2 === 0 ? 0 : Math.floor(width / 2);
    const xEnd = index % 2 === 0 ? Math.floor(width / 2) : width;
    const yStart = index < 2 ? 0 : Math.floor(height / 2);
    const yEnd = index < 2 ? Math.floor(height / 2) : height;
    let total = 0;
    let squares = 0;
    let n = 0;
    for (let y = yStart; y < yEnd; y += 1) for (let x = xStart; x < xEnd; x += 1) { const value = gray[y * width + x]; total += value; squares += value * value; n += 1; }
    const regionMean = total / Math.max(1, n);
    return { label, mean: round(regionMean), standardDeviation: round(Math.sqrt(Math.max(0, squares / Math.max(1, n) - regionMean ** 2))), pixelCount: n };
  });
  const histogram16 = Array.from({ length: 16 }, (_, bin) => ({ range: `${bin * 16}–${bin * 16 + 15}`, count: histogram.slice(bin * 16, bin * 16 + 16).reduce((a, b) => a + b, 0) }));
  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = width; overlayCanvas.height = height;
  const overlayContext = overlayCanvas.getContext('2d');
  const overlayData = overlayContext.createImageData(width, height);
  for (let i = 0; i < count; i += 1) {
    const p = i * 4;
    if (gray[i] >= threshold) {
      overlayData.data[p] = 42; overlayData.data[p + 1] = 201; overlayData.data[p + 2] = 181; overlayData.data[p + 3] = 105;
    } else {
      overlayData.data[p] = 0; overlayData.data[p + 1] = 0; overlayData.data[p + 2] = 0; overlayData.data[p + 3] = 0;
    }
  }
  overlayContext.putImageData(overlayData, 0, 0);
  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = width; sourceCanvas.height = height;
  sourceCanvas.getContext('2d').putImageData(imageData, 0, 0);
  const flags = [];
  if (sourceWidth < 256 || sourceHeight < 256) flags.push('The source raster is small. Verify the original DICOM series before relying on visual review.');
  if (percentiles.p95 - percentiles.p05 < 35) flags.push('The 5th–95th percentile intensity range is narrow in this rendered image; the export or window/level may affect visibility.');
  if (blackCount / count > 0.6) flags.push('More than 60% of pixels are near black. The image may include substantial background or unused canvas area.');
  if (whiteCount / count > 0.08) flags.push('More than 8% of pixels are near white. Check for clipping or annotation overlays.');
  if (deviation < 8) flags.push('Overall grayscale variation is low. Confirm that the selected file is a useful diagnostic display rather than a blank or heavily compressed preview.');
  if (!flags.length) flags.push('No simple technical warning threshold was crossed; this does not establish diagnostic adequacy.');
  flags.push('All image-wide and tile measurements include every pixel in the uploaded frame, including labels, borders, and background. No brain extraction or anatomical segmentation is performed.');
  flags.push('The Otsu overlay is a mathematical intensity partition only. Bright pixels are not lesions, tumours, haemorrhage, or abnormal tissue.');

  const symmetryIndex = mirrorPairs ? 100 * (1 - leftRightAbsoluteDifference / (mirrorPairs * 255)) : null;
  const metrics = {
    sourceWidth, sourceHeight, processedWidth: width, processedHeight: height, pixelCount: count,
    meanIntensity: round(mean), intensityDeviation: round(deviation), entropy: round(entropy),
    dynamicRange: round(percentiles.p95 - percentiles.p05), otsuThreshold: threshold,
    highIntensityArea: round(highIntensityCount / count * 100), symmetryIndex: round(symmetryIndex), focusVariance: round(laplacianVariance),
  };
  const advanced = {
    fileName, imageAspectRatio: round(sourceWidth / sourceHeight, 4), sourceMegapixels: round(sourceWidth * sourceHeight / 1_000_000, 3),
    intensity: { ...percentiles, minimum: histogram.findIndex((value) => value > 0), maximum: 255 - [...histogram].reverse().findIndex((value) => value > 0), medianAbsoluteDeviation: medianAbsoluteDeviation, skewness: round(skewness, 3), excessKurtosis: round(excessKurtosis, 3), coefficientOfVariationPercent: mean ? round(deviation / mean * 100) : null },
    contrast: { rmsContrast: round(deviation / 255, 4), percentileContrast: round((percentiles.p95 - percentiles.p05) / 255, 4), nearBlackPercent: round(blackCount / count * 100), nearWhitePercent: round(whiteCount / count * 100) },
    texture: { laplacianVariance: round(laplacianVariance, 2), meanGradientMagnitude: round(gradientMagnitudeSum / Math.max(1, gradientCount), 2), edgePixelPercent: round(edgeCount / Math.max(1, gradientCount) * 100, 2), orientationEnergy: orientationBins.map((value) => round(value, 1)) },
    segmentationProxy: { method: 'Otsu global threshold', threshold, pixelsAtOrAboveThresholdPercent: round(highIntensityCount / count * 100), note: 'Binary intensity class only; not a tissue or lesion segmentation.' },
    histogram16, quadrantStats, regionStats4x4: regionStats,
    symmetry: { horizontalMirrorIntensitySimilarityPercent: round(symmetryIndex), meanAbsoluteMirrorDifference: round(leftRightAbsoluteDifference / Math.max(1, mirrorPairs)), note: 'A display-space pixel comparison; not anatomical or patient-side symmetry.' },
    dicom: dicomMetadata,
    processing: { algorithmVersion: 'himri-image-engine-2.3', maximumProcessedDimension: MAX_DIMENSION, processedPixelCount: count, analysisScope: 'single 2D rendered frame', colourToGray: 'Rec. 709 luma weights: 0.2126 R + 0.7152 G + 0.0722 B', percentileMethod: 'Histogram nearest-rank cumulative count', focusMethod: 'Variance of 4-neighbour Laplacian', edgeMethod: 'Sobel gradient magnitude >= 20', thresholdMethod: 'Otsu between-class variance; proportion uses the complete frame' , pixelPaddingPolicy: 'DICOM pixel-padding values are reported but not excluded from image statistics' },
  };
  const technicalAssessment = buildTechnicalAssessment({ metrics, advanced, sourceType: dicomMetadata ? 'DICOM' : 'Raster image', flags });
  return { preview: sourceCanvas.toDataURL('image/jpeg', 0.88), overlay: overlayCanvas.toDataURL('image/png'), metrics, advanced, flags, technicalAssessment };
}

export async function analyseMRIFile(file) {
  if (!file) throw new Error('No file was selected.');
  if (file.size > 40 * 1024 * 1024) throw new Error('Each file must be smaller than 40 MB.');
  let sourceWidth;
  let sourceHeight;
  let bitmap;
  let dicomMetadata = null;
  if (/\.(dcm|dicom)$/i.test(file.name) || /dicom/i.test(file.type)) {
    const parsed = parseDicom(await file.arrayBuffer());
    sourceWidth = parsed.width;
    sourceHeight = parsed.height;
    dicomMetadata = parsed.metadata;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
    canvas.width = Math.max(1, Math.round(sourceWidth * scale));
    canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    const full = document.createElement('canvas');
    full.width = sourceWidth; full.height = sourceHeight;
    full.getContext('2d').putImageData(new ImageData(parsed.pixels, sourceWidth, sourceHeight), 0, 0);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(full, 0, 0, canvas.width, canvas.height);
    const result = buildPixelAnalysis(context.getImageData(0, 0, canvas.width, canvas.height), sourceWidth, sourceHeight, file.name, dicomMetadata);
    if (dicomMetadata.frameCount > 1) result.flags.unshift(`This DICOM contains ${dicomMetadata.frameCount} frames. Only frame 1 was analysed by this browser build; use a complete DICOM viewer for the full cine/stack.`);
    return { ...result, fileName: file.name, sourceType: 'DICOM', metadata: dicomMetadata };
  }
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
    throw new Error('Unsupported file. Choose PNG, JPEG, WebP, or an uncompressed 8/16-bit grayscale DICOM file.');
  }
  const loaded = await loadRasterFile(file);
  bitmap = loaded.image;
  sourceWidth = loaded.width;
  sourceHeight = loaded.height;
  if (sourceWidth * sourceHeight > 80_000_000) throw new Error('This source image is too large for safe browser processing.');
  const scale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, width, height);
  const result = buildPixelAnalysis(context.getImageData(0, 0, width, height), sourceWidth, sourceHeight, file.name);
  return { ...result, fileName: file.name, sourceType: file.type || 'Raster image' };
}

export function exportMRIResults(results) {
  const payload = {
    product: 'HiMRI', exportType: 'Technical image analysis export', exportedAt: new Date().toISOString(),
    scope: 'Descriptive pixel measurements and technical review prompts only; no clinical diagnosis or disease probability is generated.', results: results.map(({ preview, overlay, ...result }) => result),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `himri-image-analysis-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click(); URL.revokeObjectURL(url);
}
