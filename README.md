# HiMRI 2.4 — Vercel-ready full website + MRI/report review

This project is an incremental upgrade of the supplied HiMRI React + Vite + Express application. MRI and report processing run locally in the browser. The server receives only a summary metrics record when an MRI analysis is saved; the original image pixels and report text are not sent to the API.

## MRI image analysis

- Calculated technical-impression panel summarising measured display properties and transparent technical warning checks.
- Explicit clinical-diagnosis status: no disease label or disease probability is generated because this package does not include a trained, clinically validated brain-MRI model. The technical impression is not a diagnosis or normal/abnormal determination.

- Batch selection of up to 20 PNG, JPEG, WebP, or supported DICOM files (maximum 40 MB per file).
- Pixel-derived descriptive statistics: mean, population standard deviation, nearest-rank percentiles, median absolute deviation (MAD), skewness, excess kurtosis, entropy, coefficient of variation, histogram, and observed grayscale endpoints.
- Contrast and clipping proxies: RMS contrast, percentile contrast, near-black and near-white proportions.
- Texture/display proxies: 4-neighbour Laplacian variance, Sobel gradient magnitude, edge-pixel proportion, and gradient-orientation energy bins.
- Otsu threshold overlay and full-frame above-threshold proportion. This is a grayscale intensity class, not tissue or lesion segmentation.
- Four display quadrants and a 4×4 display-space grid, each with measured pixel values.
- Horizontal mirror comparison of display pixels. It is not patient-side or anatomical symmetry.
- DICOM extraction of common modality, series, sequence, geometry, timing, scanner, pixel representation, bit-depth, windowing, rescale, and pixel-padding metadata.
- JSON export with the full calculated result, source dimensions, algorithm details, and processing limits.

### DICOM support boundary

The current parser accepts Part 10 DICOM using uncompressed Little Endian transfer syntax, single-sample 8-bit or 16-bit grayscale Pixel Data, and a single 2D frame for calculation. It interprets Bits Stored / High Bit and signed pixel representation, applies rescale slope/intercept, and applies the DICOM window centre/width with LINEAR, LINEAR_EXACT, or SIGMOID display functions. For multi-frame files it validates the declared frame data but analyses frame 1 only. Compressed DICOM, Big Endian, RGB/multisample, 1-bit, encapsulated Pixel Data, enhanced multi-frame dimension handling, multiple series, DICOM VOI LUT sequences, NIfTI, and 3D volume reconstruction are not supported.

DICOM Pixel Padding Value / Range Limit are reported but are **not removed** from image statistics. Image-wide measurements also include background, labels, borders, and any visible overlays. Processed raster dimensions are capped at 1,536 pixels on the longest side and four million processed pixels.

## Radiology report text analysis

- Plain-text `.txt`, `.md`, or pasted-text input (50,000-character limit).
- Section extraction for exam/study, clinical history, technique, comparison, findings, impression, recommendations, limitations, and addendum; handles recognised uppercase inline headings as well as normal line-separated headings.
- Full document statistics and verbatim section blocks.
- Multiple literal terminology matches across neuroanatomy, white matter/demyelination, diffusion, enhancement, vascular, haemorrhage, infarct, trauma, infection, postoperative, and other reporting vocabulary; each match retains exact sentence, section, and heuristic negation/uncertainty status. Clause boundaries reduce negation spill-over across contrast words such as “but” and “however”.
- Measurement and unit extraction with original sentence context; sequence, laterality, date, and abbreviation extraction.
- Follow-up, comparison, and uncertainty sentence collections.
- Findings-versus-Impression term-group comparison. This is a keyword coverage prompt only, not a clinical consistency check.
- A narrow privacy-pattern counter for email, phone-like strings, MRN/patient-ID labels, and explicit DOB labels. It does not recognise all patient identifiers or names and cannot certify de-identification.
- JSON export of all extracted values and source context.

PDF and DOCX parsing, OCR, speech transcription, and automatic clinical interpretation are not included.

## Run locally

1. Install Node.js 20 or newer.
2. From this directory, run `npm install`.
3. Copy `.env.example` to `.env` and adjust settings if needed.
4. Run `npm run dev`.
5. Open `http://localhost:5177`.

Run the automated parser/DICOM regression tests with `npm test`. Build the frontend with `npm run build`.

The web client runs on port 5177 and proxies `/api` requests to the Express API on port 5005. MongoDB is optional; without `MONGODB_URI`, server-side analysis records use temporary in-memory storage.

## Clinical, scientific, and privacy boundary

HiMRI is a technical review and report-text organisation demonstration, not a validated medical device. It does not detect or rule out tumours, infarcts, haemorrhage, multiple sclerosis, or any other disease. It does not calculate disease probabilities, determine clinical urgency, or issue diagnoses. Image statistics are not radiomic biomarkers and have no validated thresholds in this project. A screenshot or single 2D frame cannot substitute for the complete DICOM study and clinical history.

The report analyser is a deterministic text parser and heuristic dictionary—not an AI radiology language model. It can miss synonyms, negation scope, complex grammar, and formatting variants. The Findings/Impression term comparison does not imply an omission or error. Outputs must not be used for diagnosis, triage, treatment decisions, or to replace a qualified radiologist's interpretation.

Images and report text are processed in the browser. When saving an MRI analysis, the API receives the case label, sequence, filename, and derived measurements, not image pixels. The existing demo authentication is not a production identity system; it does not provide production-grade session expiry, access control, audit, transport-security, or a compliant clinical data environment. Do not upload identifiable patient data to an unapproved deployment.


## Interactive preview (no npm install required)

From the project root, run a simple static server:

```bash
python -m http.server 4173
```

Then open `http://localhost:4173/preview.html`. The preview reuses the actual browser-side MRI and report analysis modules. The MRI and report workflows run locally in the browser and do not require the Express API. The preview accepts PNG/JPEG/WebP and the currently supported uncompressed Little Endian grayscale DICOM files for MRI analysis, and TXT/MD for report review.

The preview is intended for demonstration and testing, not clinical diagnosis. Use only de-identified report text and non-identifying image files.


## MRI calculated findings in 2.3

The MRI analysis page now produces a structured, calculated frame-level impression from the actual decoded pixel measurements. It includes dimensions, grayscale mean/standard deviation/median, p05–p95 range, Otsu threshold proportions, Sobel edge proportion, near-black/near-white clipping proportions, display-space mirror similarity, and screen-space quadrant intensity spread. Every displayed observation names its metric/method. These are not anatomical or disease findings.

No clinical disease diagnosis or probability is produced because no trained, clinically validated brain-MRI diagnostic model is bundled or connected. Do not interpret these technical observations as ruling a disease in or out.


## Deploy to Vercel (ZIP upload, no Git or CLI)

This package is preconfigured for Vercel Drop:

1. Open https://vercel.com/drop and sign in.
2. Drag this ZIP onto the page and select **Deploy**.
3. Vercel builds the Vite app into the root `public/` folder and detects the Express app from the root `index.js` entry point. The deployed site receives a public HTTPS URL.

No framework settings, build command, output directory, environment variables, GitHub repository, or CLI commands need to be entered manually. The `vercel.json` file sets the build command, and the npm `prebuild` hook creates a per-deployment HMAC secret used to sign stateless demo sessions across serverless instances.

### What works on first deployment

- The full React website and original styling.
- MRI and report processing in the browser.
- Name-only demo sign-in with signed stateless session tokens.
- API health, professional contact listing (empty unless configured), and contact/analysis API endpoints.
- Google sign-in stays disabled unless OAuth credentials are configured.

### Persistence caveat

Without `MONGODB_URI`, saved analysis/contact records use temporary in-memory storage. Serverless instances can restart or scale independently, so this is not durable storage. To keep records permanently, connect MongoDB later by adding `MONGODB_URI` in Vercel Project Settings → Environment Variables and redeploying. This is optional for the first demo deployment.

The name-only sign-in is not production identity management. Do not use this public demo for patient-identifiable information or clinical data. HiMRI is not a validated medical device, and its calculated MRI impression is not a disease diagnosis.

## Local development

- `npm install`
- `npm run dev` (frontend `http://localhost:5177`, API `http://localhost:5005`)
- `npm test`
- `npm run build` (Vite build emitted to `public/`, as required for Vercel static assets)

For a production-like local preview, run `npm run build` then `npm start`; the Express app serves the generated frontend and API locally. Vercel serves generated files in `public/` through its CDN.
