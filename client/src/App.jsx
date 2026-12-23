import { useEffect, useRef, useState } from 'react';
import { analyseMRIFile, buildTechnicalAssessment, exportMRIResults } from './mriAnalysis';
import { buildReportReview, exportReportReview } from './reportAnalysis';

const navItems = [
  ['home', 'Home'], ['assistant', 'AI assistance'], ['analysis', 'MRI analysis'], ['report', 'Report review'], ['professionals', 'Professionals'], ['different', 'Why HiMRI'], ['contact', 'Contact'],
];

const iconPaths = {
  brain: <><path d="M12 5a3.25 3.25 0 0 0-5.9 1.88A3.8 3.8 0 0 0 4 13.65 3.45 3.45 0 0 0 8.35 19H12"/><path d="M12 5a3.25 3.25 0 0 1 5.9 1.88A3.8 3.8 0 0 1 20 13.65 3.45 3.45 0 0 1 15.65 19H12"/><path d="M12 5v14M8 10.5c1 0 1.5.7 1.5 1.6M16 10.5c-1 0-1.5.7-1.5 1.6"/></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6"/>,
  shield: <><path d="M12 3 20 6v5c0 5-3.45 8.35-8 10-4.55-1.65-8-5-8-10V6l8-3Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/></>,
  upload: <><path d="M12 16V4M7.5 8.5 12 4l4.5 4.5"/><path d="M5 14v5h14v-5"/></>,
  spark: <path d="m12 3 1.45 5.55L19 10l-5.55 1.45L12 17l-1.45-5.55L5 10l5.55-1.45L12 3Z"/>,
  lock: <><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
  check: <path d="m5 12 4.2 4.2L19 6.5"/>,
  message: <><path d="M20 11.5a7.5 7.5 0 0 1-8 7.48 8.3 8.3 0 0 1-3.3-.74L4 20l1.55-4.18A7.2 7.2 0 0 1 4.5 12 7.5 7.5 0 0 1 12 4.5a7.5 7.5 0 0 1 8 7Z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></>,
  phone: <><path d="M5.5 4.5 8 4l1.55 4.05-1.8 1.4a15 15 0 0 0 6.75 6.75l1.4-1.8L20 16l-.5 2.5c-.25 1.23-1.42 2.03-2.66 1.8C9.47 18.9 5.1 14.53 3.7 7.16 3.47 5.92 4.27 4.75 5.5 4.5Z"/></>,
  document: <><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></>,
  scan: <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8M12 8v8"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
};

function Icon({ name, size = 20 }) { return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{iconPaths[name]}</svg>; }
function Brand() { return <button className="brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><span className="brand-mark"><Icon name="brain" size={22}/></span><span>Hi<span>MRI</span></span></button>; }

function Login({ onLogin }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const token = query.get('auth'); const displayName = query.get('name');
    if (token && displayName) { onLogin({ token, displayName, provider: 'Google' }); window.history.replaceState({}, '', window.location.pathname); return; }
    fetch('/api/auth/google/status').then((r) => r.json()).then((data) => setGoogleEnabled(Boolean(data.enabled))).catch(() => {});
  }, [onLogin]);
  async function submit(event) {
    event.preventDefault(); setError('');
    if (name.trim().length < 2) return setError('Please enter the name you would like us to use.');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/direct', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: name.trim() }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'We could not start your session.');
      onLogin(data);
    } catch (issue) { setError(issue.message); } finally { setLoading(false); }
  }
  return <div className="login-shell">
    <div className="login-art"><div className="orb orb-one"/><div className="orb orb-two"/><Brand/><div className="login-art-copy"><p className="eyebrow light">CLINICIAN-CENTERED DECISION SUPPORT</p><h1>See the image.<br/><i>Keep the human</i><br/>in the loop.</h1><p>HiMRI helps organize image-derived signals and the right next questions—without replacing clinical judgment.</p></div><div className="scan-frame"><span/><span/><span/><span/><div className="scan-core"><Icon name="brain" size={54}/><small>IMAGE REVIEW</small></div></div><p className="login-footer">Designed for responsible review. Not for emergency use or diagnosis.</p></div>
    <main className="login-panel"><div className="login-card"><Brand/><div className="login-head"><p className="eyebrow">WELCOME TO HIMRI</p><h2>Start a review workspace</h2><p>Use a display name to start a demo session, or continue with your organization’s configured Google sign-in.</p></div><form onSubmit={submit}><label className="field-label">Your name<input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dr. Priya Shah" maxLength="70"/></label>{error && <p className="form-error">{error}</p>}<button className="button primary" disabled={loading}>{loading ? 'Starting…' : 'Continue with name'}<Icon name="arrow"/></button></form><div className="separator"><span/>or<span/></div><button className="button google" onClick={() => { if (googleEnabled) window.location.assign('/api/auth/google'); }} disabled={!googleEnabled} title={googleEnabled ? 'Continue with Google' : 'Google sign-in needs Google OAuth environment variables'}><b className="google-g">G</b> Continue with Google {!googleEnabled && <small>Configuration required</small>}</button><div className="consent"><Icon name="lock" size={15}/><span>Images and report text stay in your browser. Only derived review measurements are sent when you save an MRI analysis. This demo is not a protected clinical account.</span></div></div></main>
  </div>;
}

function Header({ page, setPage, user, onLogout }) {
  const [open, setOpen] = useState(false);
  const go = (target) => { setPage(target); setOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return <header className="site-header"><div className="header-inner"><Brand/><nav className={open ? 'open' : ''}>{navItems.map(([id, label]) => <button key={id} onClick={() => go(id)} className={page === id ? 'active' : ''}>{label}</button>)}<div className="mobile-user"><span>{user.displayName}</span><button onClick={onLogout}>Sign out</button></div></nav><div className="header-actions"><span className="user-chip"><i>{user.displayName.slice(0, 1).toUpperCase()}</i>{user.displayName}</span><button className="text-button" onClick={onLogout}>Sign out</button><button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle menu"><Icon name={open ? 'close' : 'menu'}/></button></div></div></header>;
}

function Landing({ setPage }) { return <>
  <section className="hero-section"><div className="hero-copy"><p className="eyebrow">BRAIN MRI REVIEW, REIMAGINED</p><h1>Clarity for every<br/><em>image-led decision.</em></h1><p className="hero-lede">A careful workspace for reviewing brain MRI images, documenting image-derived observations, and preparing clinician-led next steps.</p><div className="hero-actions"><button className="button primary" onClick={() => setPage('analysis')}>Analyze an MRI <Icon name="arrow"/></button><button className="button quiet" onClick={() => setPage('different')}>Explore our approach</button></div><div className="trust-line"><Icon name="shield"/><span>Built with privacy and explainability in mind.</span><span className="trust-credit">Built by Aditya Kumar Manav</span></div></div><div className="hero-visual"><div className="visual-glow"/><div className="mri-card"><div className="mri-card-top"><span>NEURO REVIEW / IMAGE ONLY</span><i/><i/><i/></div><div className="mri-grid"><div className="mri-slice slice-one"><div className="brain-shape"><b/><b/></div></div><div className="mri-slice slice-two"><div className="brain-shape"><b/><b/></div></div><div className="mri-slice slice-three"><div className="brain-shape"><b/><b/></div></div><div className="mri-slice slice-four"><div className="brain-shape"><b/><b/></div></div></div><div className="mri-card-bottom"><span><i className="signal"/> Image quality review</span><span>Canvas-derived signals</span></div></div><div className="floating-note"><Icon name="spark"/><span>Human judgment<br/>stays in charge</span></div></div></section>
  <section className="principles"><div><p className="eyebrow">A CALMER, SAFER WORKFLOW</p><h2>Decision support that knows its place.</h2></div><div className="principle-grid"><article><span className="icon-square"><Icon name="scan"/></span><h3>Image-first review</h3><p>Upload an image to derive transparent technical measurements such as contrast, intensity distribution, symmetry, and focus.</p></article><article><span className="icon-square"><Icon name="spark"/></span><h3>Explainable assistance</h3><p>Every output names the calculation behind it. We do not present a black-box diagnosis as a clinical fact.</p></article><article><span className="icon-square"><Icon name="shield"/></span><h3>Privacy-conscious by design</h3><p>Images are processed in your browser. Only the metrics you choose to submit are sent to the accompanying local API.</p></article></div></section>
  <section className="cta-band"><div><p className="eyebrow light">READY WHEN YOU ARE</p><h2>Bring order to your image review.</h2></div><button className="button light-button" onClick={() => setPage('analysis')}>Open MRI analysis <Icon name="arrow"/></button></section>
</>; }

function AssistantPage() {
  const [prompt, setPrompt] = useState(''); const [answer, setAnswer] = useState(null);
  function respond(event) { event.preventDefault(); const q = prompt.trim(); if (!q) return; const urgent = /sudden|worst|seizure|unconscious|weakness|speech|emergency/i.test(q); const imaging = /mri|image|scan|contrast|lesion|tumou?r|stroke/i.test(q); setAnswer({ q, urgent, imaging }); }
  return <section className="page-wrap assistant-page"><div className="page-intro"><p className="eyebrow">AI ASSISTANCE</p><h1>A second set of <em>structured questions.</em></h1><p>Use HiMRI to organize an image-review conversation. It provides educational, non-diagnostic guidance and never replaces a qualified clinician.</p></div><div className="assistant-layout"><div className="assistant-panel"><div className="assistant-avatar"><Icon name="spark"/></div><div className="conversation"><div className="bubble bot">Tell me what you are trying to understand. I can help frame questions for a qualified radiologist or clinician.</div>{answer && <><div className="bubble user">{answer.q}</div><div className="bubble bot"><strong>{answer.urgent ? 'This may need urgent human assessment.' : 'A careful next-step framework'}</strong><p>{answer.urgent ? 'New or sudden neurological symptoms can be time-sensitive. Contact local emergency services or seek urgent in-person care now; an online tool cannot assess this safely.' : answer.imaging ? 'An MRI image needs interpretation alongside the complete scan series, sequence details, history, and examination. A single uploaded image cannot confirm or rule out a condition.' : 'HiMRI can support preparation, but it cannot assess symptoms or make a diagnosis. A clinician can put symptoms, examination findings, and imaging together.'}</p><ul><li>What specific clinical question is the MRI intended to answer?</li><li>Are the full DICOM series and sequence labels available for review?</li><li>What follow-up or safety-net symptoms should be discussed with the care team?</li></ul></div></>}</div><form className="assistant-input" onSubmit={respond}><input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ask a review-preparation question…"/><button aria-label="Send question"><Icon name="arrow"/></button></form></div><aside className="side-note"><Icon name="shield"/><h3>Safe by scope</h3><p>HiMRI does not diagnose, triage emergencies, or replace radiology reporting. If you have new or severe symptoms, seek in-person medical care.</p><div className="note-rule"/><p className="small-label">GOOD QUESTIONS TO ASK</p><button onClick={() => setPrompt('What details should I bring to an MRI review?')}>What should I bring to an MRI review? <Icon name="arrow" size={16}/></button><button onClick={() => setPrompt('How can I prepare questions for a radiologist?')}>How can I prepare questions for a radiologist? <Icon name="arrow" size={16}/></button></aside></div></section>;
}

function Metric({ label, value, detail }) { return <div className="metric"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>; }

function Histogram({ bins }) {
  const maximum = Math.max(1, ...bins.map((bin) => bin.count));
  return <div className="histogram-panel"><div className="histogram-bars">{bins.map((bin) => <div className="histogram-column" key={bin.range} title={`${bin.range}: ${bin.count.toLocaleString()} pixels`}><i style={{ height: `${Math.max(2, bin.count / maximum * 100)}%` }}/></div>)}</div><div className="histogram-axis"><span>0</span><span>64</span><span>128</span><span>192</span><span>255</span></div><p>16-bin grayscale histogram · count of pixels in each intensity interval</p></div>;
}

function DataTable({ headers, rows, emptyText }) {
  if (!rows?.length) return <p className="analysis-muted">{emptyText || 'No values available.'}</p>;
  return <div className="data-table-wrap"><table className="data-table"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}

function AnalysisPage({ user }) {
  const [files, setFiles] = useState([]);
  const [caseName, setCaseName] = useState('');
  const [sequence, setSequence] = useState('Unspecified');
  const [results, setResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const fileInput = useRef(null);

  function choose(fileList) {
    setError(''); setResults([]); setSaveStatus('');
    const selected = Array.from(fileList || []);
    if (!selected.length) return;
    if (selected.length > 20) return setError('Choose up to 20 image files per batch to keep browser memory use manageable.');
    const tooLarge = selected.find((file) => file.size > 40 * 1024 * 1024);
    if (tooLarge) return setError(`${tooLarge.name} is larger than the 40 MB per-file limit.`);
    const invalid = selected.find((file) => !(/^image\/(png|jpeg|webp)$/i.test(file.type) || /\.(dcm|dicom|png|jpe?g|webp)$/i.test(file.name)));
    if (invalid) return setError(`${invalid.name} is not a supported PNG, JPEG, WebP, or DICOM file.`);
    setFiles(selected);
  }

  async function run(event) {
    event.preventDefault();
    if (!files.length) return setError('Choose at least one image or DICOM file first.');
    setWorking(true); setError(''); setResults([]); setSaveStatus('Analysing selected files locally…');
    const completed = [];
    for (const file of files) {
      try {
        const data = await analyseMRIFile(file);
        completed.push(data);
        setResults([...completed]);
        setActiveIndex(completed.length - 1);
        try {
          const response = await fetch('/api/analyses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
            body: JSON.stringify({ caseName: caseName.trim() || 'Untitled review', sequence: data.metadata?.sequenceName && data.metadata.sequenceName !== 'Not present' ? data.metadata.sequenceName.slice(0, 40) : sequence, fileName: file.name, metrics: { ...data.metrics, advanced: data.advanced, flags: data.flags, technicalAssessment: data.technicalAssessment } }),
          });
          if (!response.ok) throw new Error('The API did not accept the metric record.');
        } catch {
          // The full result remains in browser memory and can still be exported.
        }
      } catch (issue) {
        completed.push({ fileName: file.name, error: issue.message || 'This file could not be analysed.' });
        setResults([...completed]);
        setActiveIndex(completed.length - 1);
      }
    }
    const successful = completed.filter((item) => !item.error).length;
    const failed = completed.length - successful;
    setSaveStatus(`${successful} file${successful === 1 ? '' : 's'} analysed locally${failed ? ` · ${failed} file${failed === 1 ? '' : 's'} could not be analysed` : ''}. Image pixels were not uploaded.`);
    setWorking(false);
  }

  const result = results[activeIndex];
  const successfulResults = results.filter((item) => !item.error);
  const activeAdvanced = result?.advanced;
  const technicalAssessment = result && !result.error ? (result.technicalAssessment || buildTechnicalAssessment(result)) : null;
  return <section className="page-wrap analysis-page">
    <div className="page-intro split-intro"><div><p className="eyebrow">MRI IMAGE ANALYSIS · ENGINE 2.4</p><h1>Measure what is<br/><em>actually in the file.</em></h1></div><p>Batch review raster MRI exports and supported uncompressed DICOM frames. HiMRI computes traceable pixel, intensity, texture, spatial-region, and acquisition metadata. It does not identify disease or interpret anatomy.</p></div>
    <div className="safety-banner"><Icon name="shield"/><span><b>Clinical boundary:</b> These are real measurements of the uploaded pixels—not a radiology interpretation. A screenshot or a single 2D frame cannot rule in or rule out a condition. Use the complete DICOM series and a qualified radiologist for clinical review.</span></div>
    <div className="analysis-layout">
      <form className="upload-panel" onSubmit={run}>
        <div className="panel-heading"><div><p className="eyebrow">01 / INPUT</p><h2>Set up an image batch</h2></div><span className="tiny-lock"><Icon name="lock" size={15}/> Local processing</span></div>
        <div className="case-fields">
          <label>Case label <input value={caseName} onChange={(event) => setCaseName(event.target.value)} placeholder="Optional case reference" maxLength="80"/></label>
          <label>Sequence label <select value={sequence} onChange={(event) => setSequence(event.target.value)}><option>Unspecified</option><option>T1-weighted</option><option>T2-weighted</option><option>FLAIR</option><option>DWI</option><option>ADC</option><option>SWI / GRE</option><option>Other / unknown</option></select></label>
        </div>
        <div className={'dropzone ' + (dragging ? 'dragging' : '')} onClick={() => fileInput.current?.click()} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files); }}>
          <input ref={fileInput} type="file" multiple accept=".dcm,.dicom,image/png,image/jpeg,image/webp" onChange={(event) => choose(event.target.files)}/>
          <span className="upload-symbol"><Icon name="upload"/></span><h3>{files.length ? `${files.length} file${files.length === 1 ? '' : 's'} selected` : 'Drop MRI images or DICOM files here'}</h3>
          <p>{files.length ? files.map((file) => file.name).slice(0, 3).join(' · ') + (files.length > 3 ? ` · +${files.length - 3} more` : '') : 'PNG, JPEG, WebP, or uncompressed 8/16-bit grayscale DICOM · up to 20 files'}</p>
          <button type="button" onClick={(event) => { event.stopPropagation(); fileInput.current?.click(); }}>Choose files</button>
        </div>
        <p className="input-note">Each frame is processed in this browser. DICOM support is limited to uncompressed Little Endian single-sample grayscale files; multi-frame files are read as frame 1 only. Compressed DICOM requires a full DICOM viewer.</p>
        {error && <p className="form-error">{error}</p>}
        <button className="button primary full-button" disabled={!files.length || working}>{working ? 'Analysing image batch…' : 'Run extensive image analysis'}<Icon name="arrow"/></button>
        {saveStatus && <p className="analysis-status">{saveStatus}</p>}
      </form>
      <div className="result-panel-mri">
        {!results.length ? <div className="analysis-empty"><span className="empty-symbol"><Icon name="scan" size={34}/></span><p className="eyebrow">02 / COMPUTED OUTPUT</p><h2>Pixel-derived results will appear here.</h2><p>Each successful file produces distribution statistics, contrast and texture metrics, threshold measurements, 4×4 spatial summaries, and—when available—DICOM acquisition metadata.</p><div className="empty-grid"><i/><i/><i/><i/><i/><i/></div></div> : <div className="result-content">
          <div className="result-heading"><div><p className="eyebrow">02 / ANALYSIS BATCH</p><h2>{successfulResults.length} successful · {results.length - successfulResults.length} failed</h2></div><span className="quality-pill"><i/> Computed from file</span></div>
          <div className="batch-file-list">{results.map((item, index) => <button type="button" key={`${item.fileName}-${index}`} className={activeIndex === index ? 'active' : ''} onClick={() => setActiveIndex(index)}><span>{item.fileName}</span><small>{item.error ? 'Could not analyse' : `${item.metrics.processedWidth} × ${item.metrics.processedHeight} px`}</small></button>)}</div>
          {successfulResults.length > 1 && <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">BATCH / SERIES COMPARISON</p><h3>Measured values across selected files</h3></div></div><DataTable headers={['File','Mean','Std. deviation','p05–p95 range','Entropy','Otsu threshold','Laplacian variance']} rows={successfulResults.map((item) => [item.fileName, item.metrics.meanIntensity, item.metrics.intensityDeviation, item.metrics.dynamicRange, item.metrics.entropy, item.metrics.otsuThreshold, item.metrics.focusVariance])}/><p className="analysis-muted">These are per-file technical measurements. Differences between slices may reflect sequence, windowing, scaling, position, or anatomy; they are not clinical change measurements.</p></div>}
          {result?.error ? <div className="analysis-error-card"><b>{result.fileName}</b><p>{result.error}</p></div> : result && <>
            <div className="result-heading result-file-heading"><div><p className="eyebrow">SELECTED FILE</p><h2>{result.fileName}</h2></div><span className="quality-pill"><i/>{result.sourceType}</span></div>
            <div className="image-compare"><div><img src={result.preview} alt={`Processed preview of ${result.fileName}`}/><span>Processed grayscale preview</span></div><div><img src={result.overlay} alt="Otsu intensity threshold overlay"/><span>Otsu threshold mask · not lesion segmentation</span></div></div>
            <div className="metrics-grid">
              <Metric label="Source dimensions" value={`${result.metrics.sourceWidth} × ${result.metrics.sourceHeight}`} detail="original pixels"/>
              <Metric label="Analysed raster" value={`${result.metrics.processedWidth} × ${result.metrics.processedHeight}`} detail={`${result.metrics.pixelCount.toLocaleString()} processed pixels`}/>
              <Metric label="Mean intensity" value={result.metrics.meanIntensity} detail="0–255 grayscale"/>
              <Metric label="Intensity deviation" value={result.metrics.intensityDeviation} detail="population standard deviation"/>
              <Metric label="Dynamic range" value={result.metrics.dynamicRange} detail="95th minus 5th percentile"/>
              <Metric label="Shannon entropy" value={result.metrics.entropy} detail="bits per pixel · histogram"/>
              <Metric label="Otsu threshold" value={`${result.metrics.otsuThreshold}/255`} detail={`${result.metrics.highIntensityArea}% pixels at/above threshold`}/>
              <Metric label="Laplacian variance" value={result.metrics.focusVariance.toLocaleString()} detail="edge/focus proxy · scale dependent"/>
              <Metric label="Mirror similarity" value={`${result.metrics.symmetryIndex}%`} detail="display-space pixel similarity only"/>
            </div>
            <section className="technical-assessment-card" aria-label="Calculated image assessment">
              <div className="technical-assessment-head">
                <div><p className="eyebrow">03 / CALCULATED MRI FINDINGS</p><h3>Computed image impression</h3></div>
                <span className="technical-status">{technicalAssessment.statusLabel}</span>
              </div>
              <p className="technical-assessment-summary">{technicalAssessment.summary}</p><div className="calculated-impression"><p className="eyebrow">AUTOMATICALLY CALCULATED FROM THIS IMAGE</p><p>{technicalAssessment.calculatedImpression}</p><div className="calculated-finding-grid">{technicalAssessment.calculatedFindings.map((finding) => <article key={finding.code}><b>{finding.label}</b><strong>{finding.value}</strong><small>{finding.method}</small></article>)}</div></div>
              {technicalAssessment.warnings.length > 0 ? <div className="technical-warning-list">{technicalAssessment.warnings.map((warning) => <article key={warning.code}><b>{warning.label}</b><p>{warning.detail}</p></article>)}</div> : <p className="technical-no-flags">No configured technical warning checks were triggered. This is not a normal/abnormal MRI classification.</p>}
              <div className="diagnosis-unavailable">
                <div><p className="eyebrow">DISEASE-LEVEL DIAGNOSIS</p><h4>{technicalAssessment.clinicalDiagnosis.label}</h4></div>
                <p>{technicalAssessment.clinicalDiagnosis.explanation}</p>
                <small>Disease predictions: none · Disease probabilities: none · Model: not connected</small>
              </div>
              <div className="assessment-limitations"><b>Interpretation limits</b><ul>{technicalAssessment.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul></div>
              <DataTable headers={['Calculated measurement','Value','Meaning']} rows={technicalAssessment.values}/>
            </section>
            <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">04 / DISTRIBUTION</p><h3>Grayscale histogram</h3></div></div><Histogram bins={activeAdvanced.histogram16}/><DataTable headers={['Percentile','Intensity']} rows={['p01','p05','p25','p50','p75','p95','p99'].map((key) => [key.toUpperCase(), activeAdvanced.intensity[key]])}/></div>
            <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">05 / PIXEL STATISTICS</p><h3>Intensity, contrast & texture</h3></div></div>
              <DataTable headers={['Metric','Measured value','Definition / method']} rows={[
                ['Minimum / maximum', `${activeAdvanced.intensity.minimum} / ${activeAdvanced.intensity.maximum}`, 'Observed grayscale endpoints'],
                ['Median absolute deviation (MAD)', activeAdvanced.intensity.medianAbsoluteDeviation, 'Median of absolute pixel-intensity deviations from the median'],
                ['Skewness', activeAdvanced.intensity.skewness, 'Third standardized central moment'],
                ['Excess kurtosis', activeAdvanced.intensity.excessKurtosis, 'Fourth standardized moment minus 3'],
                ['Coefficient of variation', `${activeAdvanced.intensity.coefficientOfVariationPercent ?? '—'}%`, 'Standard deviation divided by mean'],
                ['RMS contrast', activeAdvanced.contrast.rmsContrast, 'Grayscale standard deviation divided by 255'],
                ['Percentile contrast', activeAdvanced.contrast.percentileContrast, '(p95 − p05) divided by 255'],
                ['Near-black / near-white pixels', `${activeAdvanced.contrast.nearBlackPercent}% / ${activeAdvanced.contrast.nearWhitePercent}%`, 'Pixels <=2 / >=253'],
                ['Mean gradient magnitude', activeAdvanced.texture.meanGradientMagnitude, 'Sobel gradient magnitude / 4'],
                ['Edge-pixel proportion', `${activeAdvanced.texture.edgePixelPercent}%`, 'Sobel magnitude >=20 on interior pixels'],
              ]}/>
            </div>
            <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">06 / SPATIAL BREAKDOWN</p><h3>Quadrants and 4×4 grid</h3></div></div>
              <p className="analysis-muted">The following regions describe screen-space pixel values only. They are not anatomical regions, and left/right do not refer to patient laterality.</p>
              <DataTable headers={['Display quadrant','Mean intensity','Std. deviation','Pixels']} rows={activeAdvanced.quadrantStats.map((region) => [region.label, region.mean, region.standardDeviation, region.pixelCount.toLocaleString()])}/>
              <div className="region-grid">{activeAdvanced.regionStats4x4.map((region) => <div key={`${region.row}-${region.column}`}><small>R{region.row} · C{region.column}</small><b>{region.mean}</b><span>SD {region.standardDeviation}</span><i style={{ opacity: 0.25 + region.mean / 340 }}/></div>)}</div>
              <DataTable headers={['Tile','Mean','Std. deviation','Above threshold','Pixels']} rows={activeAdvanced.regionStats4x4.map((region) => [`R${region.row} C${region.column}`, region.mean, region.standardDeviation, `${region.aboveOtsuPercent}%`, region.pixelCount.toLocaleString()])}/>
            </div>
            <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">07 / DICOM METADATA</p><h3>Acquisition & geometry fields</h3></div></div>
              {activeAdvanced.dicom ? <DataTable headers={['DICOM field','Value']} rows={Object.entries(activeAdvanced.dicom).map(([key, value]) => [key, Array.isArray(value) ? value.join(', ') : typeof value === 'object' && value !== null ? JSON.stringify(value) : (value ?? 'Not present')])}/> : <p className="analysis-muted">This was a raster image. No embedded DICOM acquisition metadata was available to parse.</p>}
            </div>
            <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">08 / METHOD & WARNINGS</p><h3>How to read these values</h3></div></div>
              <div className="flag-list">{result.flags.map((flag, index) => <p key={`${index}-${flag}`}><Icon name="check" size={16}/>{flag}</p>)}</div>
              <DataTable headers={['Algorithm','Configured method']} rows={Object.entries(activeAdvanced.processing).map(([key, value]) => [key, value])}/>
            </div>
            <div className="analysis-export-row"><button type="button" className="button primary" onClick={() => exportMRIResults(successfulResults)} disabled={!successfulResults.length}>Export all results as JSON</button><button type="button" className="button quiet" onClick={() => window.print()}>Print analysis</button></div>
          </>}
        </div>}
      </div>
    </div>
  </section>;
}

function ReportPage() {
  const [report, setReport] = useState('');
  const [review, setReview] = useState(null);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const fileInput = useRef(null);
  async function loadTextFile(file) {
    if (!file) return;
    if (file.size > 1_000_000) { setError('The text file must be smaller than 1 MB.'); return; }
    if (!/\.(txt|md|text)$/i.test(file.name) && !file.type.startsWith('text/')) { setError('Choose a plain-text .txt or .md report. PDF and DOCX extraction are not enabled in this browser build.'); return; }
    try { const contents = await file.text(); setReport(contents); setReview(null); setError(''); setFileName(file.name); }
    catch { setError('The selected text file could not be read.'); }
  }
  function analyze(event) {
    event.preventDefault();
    const text = report.trim();
    if (text.length < 20) { setReview(null); setError('Paste at least 20 characters of de-identified report text.'); return; }
    if (text.length > 50000) { setReview(null); setError('The report is longer than the 50,000-character analysis limit.'); return; }
    try { setError(''); setReview(buildReportReview(text)); }
    catch (issue) { setReview(null); setError(issue.message || 'The report could not be parsed.'); }
  }
  const findingsOnly = review?.crossSectionReview?.findingsOnlyCueGroups || [];
  return <section className="page-wrap report-page">
    <div className="page-intro split-intro"><div><p className="eyebrow">RADIOLOGY REPORT ANALYSIS · ENGINE 2.1</p><h1>Extract the detail.<br/><em>Keep the exact wording.</em></h1></div><p>Analyse a de-identified report using section parsing, full-text statistics, exact sentence extraction, measurement and sequence capture, negation/uncertainty cues, and Findings-to-Impression term comparison.</p></div>
    <div className="privacy-strip"><Icon name="lock"/><span><b>Browser-only processing:</b> report text is not sent to the HiMRI API. Remove patient name, date of birth, MRN, address, and other identifiers before pasting or loading a text file. PDF/DOCX OCR or extraction is intentionally not simulated.</span></div>
    <div className="report-workspace">
      <form className="report-editor" onSubmit={analyze}>
        <div className="panel-heading"><div><p className="eyebrow">01 / SOURCE TEXT</p><h2>Paste or load a report</h2></div><span className="tiny-lock"><Icon name="lock" size={15}/> Local only</span></div>
        <textarea value={report} onChange={(event) => { setReport(event.target.value); setReview(null); setFileName(''); }} placeholder={'Paste a de-identified radiology report here…\n\nTECHNIQUE:\n…\n\nCOMPARISON:\n…\n\nFINDINGS:\n…\n\nIMPRESSION:\n…'} maxLength="50000"/>
        <div className="editor-footer"><span>{report.trim() ? `${report.trim().length.toLocaleString()} characters · ${(report.trim().match(/[\p{L}\p{N}]+/gu) || []).length.toLocaleString()} words` : 'No report text yet'}</span><span>{fileName || 'Maximum 50,000 characters'}</span></div>
        <div className="report-input-actions"><button type="button" className="button quiet" onClick={() => fileInput.current?.click()}>Load .TXT / .MD</button><input ref={fileInput} type="file" accept=".txt,.md,.text,text/plain,text/markdown" onChange={(event) => loadTextFile(event.target.files?.[0])}/><button type="button" className="button quiet" onClick={() => { setReport(''); setReview(null); setFileName(''); setError(''); }}>Clear</button></div>
        {error && <p className="form-error">{error}</p>}
        <button className="button primary full-button">Run extensive report analysis <Icon name="arrow"/></button>
      </form>
      <section className="report-output">
        {!review ? <div className="report-empty"><span className="empty-symbol"><Icon name="document" size={32}/></span><p className="eyebrow">02 / EXTRACTED DATA</p><h2>Detailed report analysis will appear here.</h2><p>HiMRI will display detected sections, literal report sentences, measurement values with their sentence context, terminology, and text-review prompts. It will not invent missing report content.</p></div> : <div className="report-results">
          <div className="result-heading"><div><p className="eyebrow">02 / REVIEW COMPLETE</p><h2>Structured text extraction</h2></div><span className="quality-pill"><i/> Browser-only</span></div>
          <div className="report-counts">
            <div><strong>{review.stats.words.toLocaleString()}</strong><span>words</span></div><div><strong>{review.stats.sentences.toLocaleString()}</strong><span>sentences</span></div><div><strong>{review.stats.sectionCountFound}/{review.stats.sectionsTotal}</strong><span>section types detected</span></div><div><strong>{review.stats.measurementCount.toLocaleString()}</strong><span>unit measurements</span></div>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">03 / TEXT PROFILE</p><h3>Document statistics</h3></div></div>
            <DataTable headers={['Statistic','Computed value']} rows={Object.entries(review.stats).map(([key, value]) => [key, typeof value === 'number' ? value.toLocaleString() : value])}/>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">04 / SECTION PARSING</p><h3>Detected structure & extracted text</h3></div></div>
            <div className="section-checks">{review.sections.map((section) => <div key={section.key} className={section.present ? 'found' : ''}><Icon name={section.present ? 'check' : 'document'} size={15}/><span>{section.label}</span><small>{section.present ? `${section.count} block${section.count === 1 ? '' : 's'} · ${section.wordCount} words` : 'not detected'}</small></div>)}</div>
            {review.parsedBlocks.map((section, index) => <details className="report-block" key={`${section.key}-${index}`} open={['Findings', 'Impression', 'Recommendations'].includes(section.key)}><summary><b>{section.label}</b><span>{section.wordCount} words · {section.sentenceCount} sentences</span></summary><p>{section.content}</p></details>)}
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">05 / TERMINOLOGY</p><h3>Literal text matches</h3></div></div>
            {review.cueSentences.length ? <DataTable headers={['Matched group','Exact term','Section','Text cue status','Verbatim sentence']} rows={review.cueSentences.map((item) => [item.category, item.term, item.section, item.status, `“${item.text}”`])}/> : <p className="analysis-muted">No terms from the configured terminology dictionary were matched in this text. This does not establish that those topics are absent from the underlying study.</p>}
            <p className="analysis-muted">Dictionary matches are literal keyword/synonym hits. Negation and uncertainty labels are heuristic only; read the complete context.</p>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">06 / MEASUREMENTS</p><h3>Numeric values with source context</h3></div></div>
            <DataTable headers={['Value as written','Section','Exact sentence']} rows={review.measurements.map((item) => [item.value, item.section, item.sentence])} emptyText="No recognized measurement units were found."/>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">07 / ACTION & CONTEXT LANGUAGE</p><h3>Follow-up, comparison & uncertainty</h3></div></div>
            <h4 className="subsection-label">Follow-up / recommendation sentences</h4><DataTable headers={['Section','Verbatim sentence']} rows={review.recommendationSentences.map((item) => [item.section, item.text])} emptyText="No configured follow-up phrase was detected."/>
            <h4 className="subsection-label">Prior-study / interval comparison sentences</h4><DataTable headers={['Section','Verbatim sentence']} rows={review.comparisonSentences.map((item) => [item.section, item.text])} emptyText="No configured comparison phrase was detected."/>
            <h4 className="subsection-label">Qualified / uncertain wording</h4><DataTable headers={['Section','Verbatim sentence']} rows={review.uncertaintySentences.map((item) => [item.section, item.text])} emptyText="No configured uncertainty phrase was detected."/>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">08 / EXTRACTED VOCABULARY</p><h3>Laterality, sequences, dates & abbreviations</h3></div></div>
            <DataTable headers={['Category','Detected values']} rows={Object.entries(review.extractedTerms).map(([key, values]) => [key, values.length ? values.join(' · ') : 'No matches'])}/>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">09 / CROSS-SECTION TEXT CHECK</p><h3>Findings vs Impression terminology</h3></div></div>
            <p className="analysis-muted">Groups detected in Findings but not detected in Impression: {findingsOnly.length ? findingsOnly.join(' · ') : 'None under the configured dictionary.'}</p><p className="analysis-muted">{review.crossSectionReview.note}</p>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">10 / PRIVACY CHECK</p><h3>Possible identifier patterns</h3></div></div>
            <DataTable headers={['Pattern type','Matches']} rows={review.privacyReview.patterns.map((item) => [item.label, item.count])}/>
            <p className="analysis-muted">{review.privacyReview.note} A zero count does not mean that the report is de-identified.</p>
          </div>
          <div className="analysis-detail-section"><div className="analysis-section-title"><div><p className="eyebrow">11 / LIMITATIONS</p><h3>Interpretation safeguards</h3></div></div><div className="flag-list">{review.technicalNotes.map((note) => <p key={note}><Icon name="check" size={16}/>{note}</p>)}</div></div>
          <div className="analysis-export-row"><button type="button" className="button primary" onClick={() => exportReportReview(review)}>Export extracted report data as JSON</button><button type="button" className="button quiet" onClick={() => window.print()}>Print report review</button></div>
        </div>}
      </section>
    </div>
  </section>;
}

function ProfessionalsPage({ user }) {
  const [contacts, setContacts] = useState([]); const [status, setStatus] = useState('loading');
  useEffect(() => { let active = true; fetch('/api/professionals', { headers: { Authorization: `Bearer ${user.token}` } }).then((response) => response.ok ? response.json() : Promise.reject()).then((data) => { if (active) { setContacts(data.contacts || []); setStatus('ready'); } }).catch(() => { if (active) setStatus('error'); }); return () => { active = false; }; }, [user.token]);
  return <section className="page-wrap professionals-page"><div className="page-intro split-intro"><div><p className="eyebrow">CONTACT PROFESSIONALS</p><h1>Reach the right<br/><em>human, directly.</em></h1></div><p>This private directory shows only professional contacts explicitly configured by your organization. It does not rank, recommend, or invent clinicians.</p></div><div className="professional-safety"><Icon name="shield"/><div><b>For emergencies, contact local emergency services.</b><span>Do not use this directory for urgent symptoms or time-sensitive care.</span></div></div>{status === 'loading' ? <div className="directory-status">Loading your organization’s contact directory…</div> : status === 'error' ? <div className="directory-status error-status">The professional directory could not be reached. Check the API connection and try again.</div> : contacts.length ? <div className="professional-grid">{contacts.map((contact) => <article className="professional-card" key={`${contact.name}-${contact.email || contact.phone}`}><div className="professional-top"><span className="professional-avatar">{contact.name.slice(0, 1).toUpperCase()}</span><div><p className="eyebrow">{contact.role || 'CARE CONTACT'}</p><h2>{contact.name}</h2></div></div><p className="professional-purpose">{contact.purpose || 'Contact this professional through the configured details below.'}</p><div className="direct-actions">{contact.phone && <a href={`tel:${contact.phone}`}><Icon name="phone" size={17}/><span><small>CALL</small>{contact.phone}</span></a>}{contact.email && <a href={`mailto:${contact.email}`}><Icon name="message" size={17}/><span><small>EMAIL</small>{contact.email}</span></a>}</div>{contact.hours && <p className="contact-hours">{contact.hours}</p>}</article>)}</div> : <div className="directory-empty"><span className="empty-symbol"><Icon name="phone" size={30}/></span><p className="eyebrow">DIRECTORY NOT YET CONFIGURED</p><h2>No professional contacts have been published for this workspace.</h2><p>To protect patients and professionals, HiMRI never invents a name, phone number, or email address. Add approved contact records to <code>HIMRI_PROFESSIONALS</code> on the server, then reload this page.</p><div className="directory-note"><Icon name="lock" size={16}/><span>Only contacts explicitly entered by your deployment team are shown here.</span></div></div>}<section className="professional-guidance"><div><p className="eyebrow">CONTACT WITH CONTEXT</p><h2>Before you call or email</h2></div><div><p>Have the report date, imaging location, and your non-identifying question ready. A professional needs the complete imaging study and clinical context—not a single screenshot—to advise safely.</p><p>Do not include patient-identifying details in an email unless your organization’s approved secure channel is being used.</p></div></section></section>;
}

function DifferentPage({ setPage }) { return <section className="page-wrap different-page"><div className="page-intro narrow"><p className="eyebrow">WHY WE ARE DIFFERENT</p><h1>Built around the <em>limits</em> of automation.</h1><p>In a clinical setting, confidence should come from a traceable process—not an impressive-looking number with no context.</p></div><div className="difference-list"><article><div className="difference-number">01</div><div><h2>We do not invent clinical certainty.</h2><p>HiMRI does not assign a disease label, probability of illness, or performance score to an uploaded image. The MRI page shows the underlying pixel calculations and distinguishes technical image signals from clinical interpretation.</p></div><Icon name="shield" size={32}/></article><article><div className="difference-number">02</div><div><h2>Images stay with the reviewer.</h2><p>Image processing occurs in the browser using Canvas. The image is not sent to the HiMRI API. If you save an analysis, only a case label, sequence choice, filename, and the derived measurements are recorded.</p></div><Icon name="lock" size={32}/></article><article><div className="difference-number">03</div><div><h2>Assistance is designed to be inspectable.</h2><p>The guidance screen helps frame conversations and safety questions. It is explicit about when it cannot help, and directs emergencies toward immediate in-person care.</p></div><Icon name="spark" size={32}/></article></div><section className="approach-card"><div><p className="eyebrow">THE HIMRI PROMISE</p><h2>Support the reviewer.<br/>Respect the patient.</h2></div><div><p>Clinical decision support must be validated for its setting, monitored over time, and used by trained professionals with the complete clinical context. HiMRI is an educational implementation of those principles—not a cleared medical device.</p><button className="button primary" onClick={() => setPage('analysis')}>Open image review <Icon name="arrow"/></button></div></section></section>; }

function ContactPage({ user }) { const [form, setForm] = useState({ email: '', role: '', message: '' }); const [state, setState] = useState(''); const update = (e) => setForm({ ...form, [e.target.name]: e.target.value }); async function submit(e) { e.preventDefault(); setState('Sending…'); try { const response = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify(form) }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setState('Thank you—your message has been received.'); setForm({ email: '', role: '', message: '' }); } catch (issue) { setState(issue.message || 'Could not send your message.'); } } return <section className="page-wrap contact-page"><div className="contact-side"><p className="eyebrow">CONTACT HIMRI</p><h1>Let’s make image review <em>more considered.</em></h1><p>Have a question about the demo, responsible deployment, or a proposed clinical workflow? Send us a note.</p><div className="contact-commitment"><Icon name="message"/><div><h3>Thoughtful replies</h3><p>We use this form only to respond to your enquiry. Please do not include patient-identifying information.</p></div></div></div><form className="contact-form" onSubmit={submit}><div className="panel-heading"><div><p className="eyebrow">SEND A MESSAGE</p><h2>We’re listening.</h2></div></div><label>Email address<input type="email" required name="email" value={form.email} onChange={update} placeholder="you@organization.org"/></label><label>Your role<select name="role" value={form.role} onChange={update} required><option value="">Select one</option><option>Clinician / radiologist</option><option>Researcher</option><option>Health system team</option><option>Student</option><option>Other</option></select></label><label>Message<textarea name="message" value={form.message} onChange={update} placeholder="How can we help?" required maxLength="2000"/></label>{state && <p className={state.startsWith('Thank') ? 'success-message' : 'form-error'}>{state}</p>}<button className="button primary">Send message <Icon name="arrow"/></button><p className="contact-disclaimer"><Icon name="lock" size={14}/> Do not send protected health information or emergency requests.</p></form></section>; }

export default function App() { const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('himri-user')) || null; } catch { return null; } }); const [page, setPage] = useState('home'); const login = (data) => { const next = { token: data.token, displayName: data.displayName, provider: data.provider || 'Direct' }; localStorage.setItem('himri-user', JSON.stringify(next)); setUser(next); }; const logout = () => { localStorage.removeItem('himri-user'); setUser(null); setPage('home'); }; if (!user) return <Login onLogin={login}/>; let screen = page === 'assistant' ? <AssistantPage/> : page === 'analysis' ? <AnalysisPage user={user}/> : page === 'report' ? <ReportPage/> : page === 'professionals' ? <ProfessionalsPage user={user}/> : page === 'different' ? <DifferentPage setPage={setPage}/> : page === 'contact' ? <ContactPage user={user}/> : <Landing setPage={setPage}/>; return <><Header page={page} setPage={setPage} user={user} onLogout={logout}/><main>{screen}</main><footer><Brand/><span>HiMRI · Explainable image-review decision support</span><span>Not for diagnosis or emergency use.</span></footer></>; }