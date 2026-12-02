/*
 * HiMRI report text parser.
 * It extracts structure, verbatim sentences, units, and explicit language cues.
 * It does not resolve medical meaning, assess urgency, or generate a diagnosis.
 */

const SECTION_RULES = [
  { key: 'Exam', label: 'Exam / Study', pattern: /^(?:exam(?:ination)?|study|procedure|mri(?: of)?|ct(?: of)?|diagnostic imaging)\b/i },
  { key: 'Clinical history', label: 'Clinical history / Indication', pattern: /^(?:clinical history|clinical information|history|indication|clinical indication|reason for (?:exam|study)|provided history|referring diagnosis)\b/i },
  { key: 'Technique', label: 'Technique', pattern: /^(?:technique|protocol|sequence(?:s)?|acquisition|scan technique)\b/i },
  { key: 'Comparison', label: 'Comparison', pattern: /^(?:comparison|comparisons|compared with|prior studies?|previous studies?|correlation with prior)\b/i },
  { key: 'Findings', label: 'Findings', pattern: /^(?:findings?|observations?|description|body of report)\b/i },
  { key: 'Impression', label: 'Impression / Conclusion', pattern: /^(?:impression|conclusion|conclusions|summary|opinion)\b/i },
  { key: 'Recommendations', label: 'Recommendation / Follow-up', pattern: /^(?:recommendations?|recommendation|follow[- ]?up|management|suggestions?)\b/i },
  { key: 'Limitations', label: 'Limitations', pattern: /^(?:limitations?|study limitations?|technical limitations?)\b/i },
  { key: 'Addendum', label: 'Addendum', pattern: /^(?:addendum|addenda|supplement|supplemental report)\b/i },
];

const CUE_DEFINITIONS = [
  { id: 'diffusion', label: 'Diffusion / ADC terminology', pattern: /\b(?:diffusion[- ]weighted|diffusion restriction|restricted diffusion|DWI|ADC|apparent diffusion coefficient)\b/i },
  { id: 'enhancement', label: 'Enhancement / contrast terminology', pattern: /\b(?:enhancement|enhancing|post[- ]contrast|contrast[- ]enhanced|gadolinium|without contrast|with contrast)\b/i },
  { id: 'haemorrhage', label: 'Haemorrhage terminology', pattern: /\b(?:hemorrhag\w*|haemorrhag\w*|blood products?|microhemorrhag\w*|microbleed\w*|hemosiderin)\b/i },
  { id: 'infarction', label: 'Infarct / ischaemia terminology', pattern: /\b(?:infarct\w*|infarction|ischemi\w*|ischaemi\w*|acute ischemic|acute ischaemic)\b/i },
  { id: 'mass', label: 'Mass / lesion terminology', pattern: /\b(?:mass effect|mass lesion|lesion\w*|neoplasm\w*|tumou?r\w*|space[- ]occupying|SOL)\b/i },
  { id: 'oedema', label: 'Oedema terminology', pattern: /\b(?:edema|oedema|vasogenic|cytotoxic)\b/i },
  { id: 'white-matter', label: 'White-matter signal terminology', pattern: /\b(?:white matter|periventricular|subcortical|FLAIR hyperintensit\w*|T2 hyperintensit\w*|small vessel|microvascular)\b/i },
  { id: 'brain-anatomy', label: 'Brain anatomy / regional structures', pattern: /\b(?:frontal|temporal|parietal|occipital|insular|limbic) lob(?:e|es)\b|\b(?:basal ganglia|thalam(?:us|i)|hippocamp(?:us|i)|corpus callosum|internal capsule|external capsule|centrum semiovale|cerebral peduncle|cerebellopontine angle|cerebral hemispher\w*|cerebral cortex|gray[- ]white matter differentiation)\b/i },
  { id: 'demyelination', label: 'Demyelination / plaque terminology', pattern: /\b(?:demyelinating|demyelination|demyelinating plaques?|multiple sclerosis|MS plaques?|white matter plaques?|perivenular lesions?)\b/i },
  { id: 'infection', label: 'Infection / inflammatory terminology', pattern: /\b(?:abscess\w*|cerebritis|encephalitis|meningitis|ventriculitis|infectious process|inflammatory process|granuloma\w*)\b/i },
  { id: 'trauma', label: 'Traumatic injury terminology', pattern: /\b(?:contusion\w*|diffuse axonal injury|traumatic brain injury|shear injur\w*|subgaleal|scalp hematoma|scalp haematoma)\b/i },
  { id: 'postoperative', label: 'Postoperative / treatment-change terminology', pattern: /\b(?:post[- ]?operative|postsurgical|post[- ]?surgical|craniotomy|resection cavity|surgical bed|radiation necrosis|treatment[- ]related change)\b/i },
  { id: 'orbits-skullbase', label: 'Orbit / skull-base terminology', pattern: /\b(?:orbit\w*|optic nerve|optic chiasm|cavernous sinus|clivus|foramen magnum|craniocervical junction|skull base|cranial nerves?)\b/i },
  { id: 'midline', label: 'Midline / shift terminology', pattern: /\b(?:midline shift|midline structures?|subfalcine|herniation)\b/i },
  { id: 'ventricles', label: 'Ventricular / hydrocephalus terminology', pattern: /\b(?:ventricl\w*|hydrocephal\w*|ventriculomegaly|sulcal effacement|cistern\w*)\b/i },
  { id: 'atrophy', label: 'Volume / atrophy terminology', pattern: /\b(?:atrophy|volume loss|parenchymal volume|cerebral volume|cerebellar volume)\b/i },
  { id: 'extra-axial', label: 'Extra-axial terminology', pattern: /\b(?:extra[- ]axial|subdural|epidural|subarachnoid|meningeal)\b/i },
  { id: 'susceptibility', label: 'Susceptibility terminology', pattern: /\b(?:susceptibility|SWI|GRE|gradient[- ]echo|blooming)\b/i },
  { id: 'sinus', label: 'Sinus / mastoid terminology', pattern: /\b(?:paranasal sinus\w*|mastoid\w*|mucosal thickening|sinus disease)\b/i },
  { id: 'pituitary', label: 'Sellar / pituitary terminology', pattern: /\b(?:pituitary|sella(?:r)?|suprasellar|parasellar)\b/i },
  { id: 'posterior-fossa', label: 'Posterior fossa terminology', pattern: /\b(?:posterior fossa|cerebell\w*|brain ?stem|pons|medulla|fourth ventricle)\b/i },
  { id: 'vascular', label: 'Vascular terminology', pattern: /\b(?:aneurysm\w*|vascular flow voids?|arterial|venous|venous sinus|stenosis|occlusion|dissection)\b/i },
  { id: 'fracture', label: 'Bone / skull terminology', pattern: /\b(?:fracture\w*|calvar\w*|skull|osseous|bone marrow)\b/i },
];

const NEGATION = /\b(?:no|not|without|absent|absence of|negative for|free of|there is no|there are no|neither|unremarkable|normal)\b/i;
const UNCERTAINTY = /\b(?:may represent|might represent|could represent|possibly|possible|possibly represents|cannot exclude|can not exclude|not excluded|questionable|equivocal|suspicious for|concerning for|suggestive of|likely|unlikely|favou?r(?:s|able)?|versus|\bvs\.?\b)\b/i;
const FOLLOW_UP = /\b(?:follow[- ]?up|recommend(?:ed|ation|ations)?|suggest(?:ed|ion|ions)?|consider (?:repeat|follow|clinical|further)|short[- ]term|interval (?:MRI|imaging|follow[- ]?up)|correlat(?:e|ed|ion) clinically|further evaluation|further work[- ]up)\b/i;
const COMPARISON = /\b(?:compared with|comparison|prior (?:study|MRI|exam|examination|imaging)|previous (?:study|MRI|exam|examination|imaging)|interval (?:change|development|increase|decrease)|since (?:the )?(?:prior|previous)|stable since|new since)\b/i;
const LATERALITY = /\b(?:left|right|bilateral|bilaterally|midline|unilateral)\b/gi;
const MEASUREMENT = /\b\d+(?:\.\d+)?(?:\s*[x×]\s*\d+(?:\.\d+)?){1,3}\s*(?:mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|mL|ml|cc|months?|weeks?|days?|years?)\b|\b\d+(?:\.\d+)?\s*(?:mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|mL|ml|cc|months?|weeks?|days?|years?|ms|millisecond\w*|s|sec(?:ond)?s?|Hz|kHz|T|tesla)\b/gi;
const DATE_PATTERN = /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{2,4})\b/gi;
const SEQUENCE_PATTERN = /\b(?:T1|T2|T1[- ]?weighted|T2[- ]?weighted|FLAIR|DWI|ADC|SWI|GRE|STIR|MPRAGE|SPACE|CISS|FIESTA|TOF|time[- ]of[- ]flight|diffusion|perfusion|T1 post[- ]contrast|T1+C)\b/gi;
const ABBREVIATION_PATTERN = /\b[A-Z][A-Z0-9]{1,7}\b/g;
const PRIVACY_PATTERNS = [
  { label: 'Email-like strings', pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  { label: 'Phone-like strings', pattern: /(?<!\w)(?:\+?\d{1,3}[ .-]?)?(?:\(\d{2,4}\)[ .-]?)?\d{3}[ .-]?\d{3,4}(?!\w)/g },
  { label: 'MRN / patient ID labels', pattern: /\b(?:MRN|medical record number|patient ID|patient number)\s*[:#-]?\s*[A-Z0-9-]{3,}\b/gi },
  { label: 'Explicit date-of-birth labels', pattern: /\b(?:DOB|date of birth|birth date)\s*[:#-]?\s*\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b/gi },
];

function splitSentences(text) {
  const protectedText = String(text || '')
    .replace(/(\d)\.(\d)/g, '$1\uE000$2')
    .replace(/\b(e\.g|i\.e|Dr|Mr|Mrs|Ms|Prof|Fig|vs)\./gi, '$1\uE001');
  return protectedText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.replace(/\uE000/g, '.').replace(/\uE001/g, '.').trim())
    .filter(Boolean);
}

function parseHeader(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;
  for (const rule of SECTION_RULES) {
    const match = trimmed.match(rule.pattern);
    if (!match) continue;
    const rawRemainder = trimmed.slice(match[0].length);
    const hasSeparator = /^\s*[:\-–—]/.test(rawRemainder);
    const remainder = rawRemainder.replace(/^\s*(?::|[-–—])\s*/, '').trim();
    const standaloneHeading = !rawRemainder.trim() || (/^[A-Z0-9 \/-]+$/.test(trimmed) && trimmed.length <= 60);
    const bareImagingExamHeading = rule.key === 'Exam' && /^MRI(?:\s+OF)?\s+/i.test(trimmed) && trimmed.length <= 100;
    if (hasSeparator || standaloneHeading || bareImagingExamHeading) return { ...rule, remainder };
  }
  return null;
}

function extractSections(text) {
  // Some plain-text exports put several uppercase section labels on one line.
  // Split only recognised uppercase heading labels followed by a colon/dash.
  const normalisedText = text.replace(/([^\n])[ \t]+(?=(?:EXAM(?:INATION)?|STUDY|PROCEDURE|CLINICAL HISTORY|CLINICAL INFORMATION|HISTORY|INDICATION|TECHNIQUE|PROTOCOL|SEQUENCES?|COMPARISON|FINDINGS?|OBSERVATIONS?|IMPRESSION|CONCLUSION|SUMMARY|RECOMMENDATIONS?|FOLLOW[- ]?UP|LIMITATIONS?|ADDENDUM)\s*[:\-–—])/g, '$1\n');
  const sections = [];
  let current = { key: 'Preamble', label: 'Preamble / Unlabelled text', content: '' };
  const flush = () => {
    const content = current.content.trim();
    if (content) sections.push({ ...current, content, wordCount: countWords(content), sentenceCount: splitSentences(content).length });
  };
  for (const line of normalisedText.replace(/\r\n?/g, '\n').split('\n')) {
    const header = parseHeader(line);
    if (header) {
      flush();
      current = { key: header.key, label: header.label, content: header.remainder || '' };
    } else {
      current.content += `${current.content ? '\n' : ''}${line}`;
    }
  }
  flush();
  return sections;
}

function countWords(text) {
  return (text.match(/[\p{L}\p{N}]+(?:['’‑-][\p{L}\p{N}]+)*/gu) || []).length;
}

function uniqueMatches(text, pattern) {
  const matches = [...text.matchAll(pattern)].map((match) => match[0]);
  return [...new Set(matches.map((value) => value.trim()))];
}

function getCueStatus(sentence, match) {
  const matchIndex = Number.isInteger(match.index) ? match.index : sentence.toLowerCase().indexOf(String(match[0] || match).toLowerCase());
  const matchLength = String(match[0] || match).length;
  const boundaries = /;|\b(?:but|however|yet|whereas|although|nevertheless|conversely|in contrast)\b/gi;
  let clauseStart = 0;
  let clauseEnd = sentence.length;
  for (const boundary of sentence.matchAll(boundaries)) {
    const boundaryEnd = boundary.index + boundary[0].length;
    if (boundary.index < matchIndex) clauseStart = boundaryEnd;
    else { clauseEnd = boundary.index; break; }
  }
  const relativeStart = Math.max(0, matchIndex - clauseStart);
  const clause = sentence.slice(clauseStart, clauseEnd);
  const prefix = clause.slice(Math.max(0, relativeStart - 100), relativeStart);
  const suffix = clause.slice(relativeStart + matchLength, Math.min(clause.length, relativeStart + matchLength + 90));
  if (UNCERTAINTY.test(clause)) return 'Qualified / uncertain wording in same clause';
  const negatedBefore = /\b(?:no|not|without|absent|absence of|negative for|free of|neither|unremarkable|normal|fails to (?:show|demonstrate|reveal)|does not (?:show|demonstrate|reveal))\b/i.test(prefix);
  const negatedAfter = /\b(?:(?:is|are|was|were|has been|have been)\s+)?(?:not seen|not identified|not demonstrated|not visuali[sz]ed|not present|absent|excluded|ruled out|negative)\b/i.test(suffix);
  if (negatedBefore || negatedAfter) return 'Negated wording in same clause';
  return 'Term present in text';
}

function collectCueSentences(sections) {
  const collected = [];
  for (const section of sections) {
    for (const sentence of splitSentences(section.content)) {
      for (const cue of CUE_DEFINITIONS) {
        const pattern = new RegExp(cue.pattern.source, 'gi');
        for (const match of sentence.matchAll(pattern)) {
          collected.push({ id: `${section.key}-${cue.id}-${collected.length}`, category: cue.label, term: match[0], section: section.key, status: getCueStatus(sentence, match), text: sentence });
        }
      }
    }
  }
  return collected;
}

function collectSentences(sections, pattern, kind) {
  const output = [];
  const sentencePattern = new RegExp(pattern.source, pattern.flags.replace('g', ''));
  for (const section of sections) {
    for (const sentence of splitSentences(section.content)) {
      if (sentencePattern.test(sentence)) output.push({ id: `${kind}-${output.length}`, section: section.key, text: sentence });
    }
  }
  return output;
}

export function buildReportReview(inputText) {
  const text = String(inputText || '').replace(/\u0000/g, '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw new Error('Paste a report or load a text file first.');
  const sections = extractSections(text);
  const words = countWords(text);
  const sentences = splitSentences(text);
  const sectionSummary = SECTION_RULES.map((rule) => {
    const matches = sections.filter((section) => section.key === rule.key);
    return { key: rule.key, label: rule.label, present: matches.length > 0, count: matches.length, wordCount: matches.reduce((sum, section) => sum + section.wordCount, 0), text: matches.map((section) => section.content).join('\n\n') };
  });
  const cueSentences = collectCueSentences(sections);
  const measurementSentences = collectSentences(sections, MEASUREMENT, 'measurement');
  const recommendationSentences = collectSentences(sections, FOLLOW_UP, 'recommendation');
  const comparisonSentences = collectSentences(sections, COMPARISON, 'comparison');
  const uncertaintySentences = collectSentences(sections, UNCERTAINTY, 'uncertainty');
  const lateralityTerms = uniqueMatches(text, LATERALITY);
  const measurements = [];
  for (const section of sections) {
    for (const sentence of splitSentences(section.content)) {
      for (const match of sentence.matchAll(MEASUREMENT)) {
        measurements.push({ value: match[0], section: section.key, sentence });
      }
    }
  }
  const sequenceTerms = uniqueMatches(text, SEQUENCE_PATTERN);
  const dates = uniqueMatches(text, DATE_PATTERN);
  const abbreviations = uniqueMatches(text, ABBREVIATION_PATTERN).filter((value) => !['MRI', 'CT', 'AND', 'THE', 'FOR', 'WITH', 'WITHOUT', 'OF', 'NO', 'OR', 'IN', 'ON', 'TO', 'A', 'AN', 'BRAIN', 'CONTRAST', 'CLINICAL', 'HISTORY', 'FINDINGS', 'IMPRESSION', 'TECHNIQUE', 'COMPARISON', 'EXAM', 'REPORT', 'STUDY', 'INDICATION', 'CONCLUSION', 'RECOMMENDATION'].includes(value));
  const findings = sections.filter((section) => section.key === 'Findings').map((section) => section.content).join('\n');
  const impression = sections.filter((section) => section.key === 'Impression').map((section) => section.content).join('\n');
  const findingsCues = CUE_DEFINITIONS.filter((cue) => cue.pattern.test(findings)).map((cue) => cue.label);
  const impressionCues = CUE_DEFINITIONS.filter((cue) => cue.pattern.test(impression)).map((cue) => cue.label);
  const findingsOnlyCueGroups = findingsCues.filter((label) => !impressionCues.includes(label));
  const paragraphCount = text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean).length;
  const nonEmptyLines = text.split('\n').map((line) => line.trim()).filter(Boolean).length;
  const averageSentenceWords = sentences.length ? words / sentences.length : 0;
  const sortedSentenceLengths = sentences.map(countWords).sort((a, b) => a - b);
  const medianSentenceWords = sortedSentenceLengths.length ? sortedSentenceLengths[Math.floor(sortedSentenceLengths.length / 2)] : 0;
  const uniqueWordCount = new Set((text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || [])).size;
  const privacyReview = PRIVACY_PATTERNS.map(({ label, pattern }) => ({ label, count: [...text.matchAll(new RegExp(pattern.source, pattern.flags))].length }));
  const possibleIdentifierCount = privacyReview.reduce((sum, item) => sum + item.count, 0);
  const findingsAndImpressionBothPresent = Boolean(findings.trim() && impression.trim());

  return {
    algorithmVersion: 'himri-report-engine-2.1',
    stats: {
      characters: text.length, words, uniqueWords: uniqueWordCount, sentences: sentences.length,
      paragraphs: paragraphCount, nonEmptyLines, averageWordsPerSentence: Number(averageSentenceWords.toFixed(1)),
      medianWordsPerSentence: medianSentenceWords, averageCharactersPerWord: words ? Number((text.replace(/\s/g, '').length / words).toFixed(1)) : 0,
      sectionCountFound: sectionSummary.filter((section) => section.present).length,
      sectionsTotal: sectionSummary.length, measurementCount: measurements.length,
      sequenceTermCount: sequenceTerms.length, abbreviationCount: abbreviations.length,
    },
    sections: sectionSummary,
    parsedBlocks: sections,
    cueSentences,
    measurements,
    recommendationSentences,
    comparisonSentences,
    uncertaintySentences,
    extractedTerms: { laterality: lateralityTerms, sequences: sequenceTerms, dates, abbreviations },
    privacyReview: { possibleIdentifierCount, patterns: privacyReview, note: 'This is a narrow pattern check for email, phone-like strings, MRN/patient-ID labels, and explicit DOB labels. It cannot reliably identify names or all patient identifiers.' },
    crossSectionReview: {
      findingsAndImpressionBothPresent,
      findingsOnlyCueGroups,
      note: findingsAndImpressionBothPresent ? 'These are term groups found in Findings but not detected in Impression. This is a text-matching prompt only; it does not imply omission, disagreement, or an error.' : 'A Findings and/or Impression section was not detected, so cross-section text matching was not run.',
    },
    literalFollowUpText: recommendationSentences,
    technicalNotes: [
      'Every extracted phrase is taken from the pasted report text. The parser does not verify that the report is accurate or complete.',
      'Negation and uncertainty labels are heuristic and clause-local. Review the full sentence and surrounding paragraph; the parser can misclassify complex grammar.',
      'This report parser does not assign diagnoses, severity, urgency, cancer risk, or treatment recommendations.',
      'A narrow pattern-based privacy check counts some email, phone, MRN/ID, and DOB patterns. It does not reliably find names or all identifiers; manually de-identify the report before use.',
    ],
  };
}

export function exportReportReview(review) {
  const payload = { product: 'HiMRI', exportType: 'Structured report text extraction', exportedAt: new Date().toISOString(), ...review };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `himri-report-review-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click(); URL.revokeObjectURL(url);
}
