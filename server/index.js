import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import path from 'node:path';
import { createOAuthState, createSession, readSession, verifyOAuthState } from './session.js';

const app = express();
const port = Number(process.env.HIMRI_PORT || 5005);
const memoryAnalyses = [];
const memoryMessages = [];
let databaseReady = false;
let databasePromise = null;

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '100kb' }));

const analysisSchema = new mongoose.Schema({ user: String, caseName: String, sequence: String, fileName: String, metrics: Object }, { timestamps: true });
const messageSchema = new mongoose.Schema({ user: String, email: String, role: String, message: String }, { timestamps: true });
const Analysis = mongoose.models.HimriAnalysis || mongoose.model('HimriAnalysis', analysisSchema);
const Message = mongoose.models.HimriMessage || mongoose.model('HimriMessage', messageSchema);

function publicUser(session) {
  return { token: session.token, displayName: session.displayName, provider: session.provider };
}

function auth(req, res, next) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const session = readSession(token);
  if (!session) return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  req.session = session;
  next();
}

function safeText(value, max, field) {
  const text = String(value || '').trim();
  if (!text || text.length > max) throw new Error(`${field} is required and must be no longer than ${max} characters.`);
  return text;
}

async function ensureDatabase() {
  if (!process.env.MONGODB_URI) return false;
  if (mongoose.connection.readyState === 1) {
    databaseReady = true;
    return true;
  }
  if (!databasePromise) {
    databasePromise = mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 3000 })
      .then(() => { databaseReady = true; console.log('HiMRI connected to MongoDB.'); return true; })
      .catch((error) => { databaseReady = false; console.warn(`MongoDB unavailable; using temporary memory records. (${error.message})`); return false; });
  }
  return databasePromise;
}

// Connect lazily: Vercel invokes this app as a serverless function, not as a long-running server.
app.use('/api', async (_req, _res, next) => {
  try { await ensureDatabase(); } catch { /* API remains usable in temporary-memory mode. */ }
  next();
});

function getProfessionals() {
  if (!process.env.HIMRI_PROFESSIONALS) return [];
  try {
    const raw = JSON.parse(process.env.HIMRI_PROFESSIONALS);
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 20).map((entry) => {
      const text = (value, max) => String(value || '').trim().slice(0, max);
      const phone = text(entry.phone, 40);
      const email = text(entry.email, 254);
      return {
        name: text(entry.name, 100), role: text(entry.role, 100), purpose: text(entry.purpose, 300), hours: text(entry.hours, 100),
        phone: /^[0-9+().\-\s]{3,40}$/.test(phone) ? phone : '',
        email: /^\S+@\S+\.\S+$/.test(email) ? email : '',
      };
    }).filter((entry) => entry.name && (entry.phone || entry.email));
  } catch { return []; }
}

app.get('/api/health', (_req, res) => res.json({
  status: 'ok', service: 'HiMRI API', deployment: process.env.VERCEL ? 'vercel' : 'local',
  storage: databaseReady ? 'mongodb' : 'temporary-memory', imageStorage: 'none',
}));

app.get('/api/auth/google/status', (_req, res) => res.json({ enabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) }));

app.post('/api/auth/direct', (req, res) => {
  try {
    const displayName = safeText(req.body?.displayName, 70, 'Name');
    res.status(201).json(publicUser(createSession(displayName)));
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/api/auth/google', (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({ error: 'Google sign-in is optional and has not been configured.' });
  }
  const host = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : `${req.protocol}://${req.get('host')}`;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${host}/api/auth/google/callback`;
  const state = createOAuthState();
  const query = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri,
    response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query}`);
});

app.get('/api/auth/google/callback', async (req, res) => {
  const host = process.env.FRONTEND_ORIGIN || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5177');
  if (!verifyOAuthState(String(req.query.state || '')) || !req.query.code) return res.redirect(`${host}?auth_error=google`);
  try {
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5005'}/api/auth/google/callback`;
    const tokens = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: String(req.query.code), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
    }).then((response) => response.ok ? response.json() : Promise.reject(new Error('Google token exchange failed.')));
    const identity = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` } })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Google profile request failed.')));
    const session = createSession(identity.name || identity.email || 'Google user', 'Google');
    const query = new URLSearchParams({ auth: session.token, name: session.displayName });
    res.redirect(`${host}?${query}`);
  } catch { res.redirect(`${host}?auth_error=google`); }
});

app.get('/api/professionals', auth, (_req, res) => res.json({ contacts: getProfessionals() }));

app.post('/api/analyses', auth, async (req, res, next) => {
  try {
    const metrics = req.body?.metrics || {};
    const numeric = ['sourceWidth', 'sourceHeight', 'processedWidth', 'processedHeight', 'pixelCount', 'meanIntensity', 'intensityDeviation', 'entropy', 'dynamicRange', 'otsuThreshold', 'highIntensityArea', 'symmetryIndex', 'focusVariance'];
    for (const key of numeric) if (!Number.isFinite(Number(metrics[key]))) throw new Error(`Missing or invalid ${key}.`);
    if (Number(metrics.pixelCount) > 4000000 || Number(metrics.sourceWidth) > 20000 || Number(metrics.sourceHeight) > 20000) throw new Error('Image metrics exceed accepted bounds (maximum 4,000,000 processed pixels).');
    const record = {
      user: req.session.displayName, caseName: safeText(req.body.caseName, 80, 'Case label'),
      sequence: safeText(req.body.sequence, 40, 'Sequence'), fileName: safeText(req.body.fileName, 180, 'File name'), metrics,
    };
    const saved = databaseReady ? await Analysis.create(record) : { _id: `memory-${Date.now()}`, ...record, createdAt: new Date() };
    if (!databaseReady) memoryAnalyses.unshift(saved);
    res.status(201).json({ id: saved._id, createdAt: saved.createdAt, storage: databaseReady ? 'mongodb' : 'temporary-memory', note: 'No image data was stored.' });
  } catch (error) { next(error); }
});

app.get('/api/analyses', auth, async (req, res, next) => {
  try {
    const records = databaseReady
      ? await Analysis.find({ user: req.session.displayName }).sort({ createdAt: -1 }).limit(20).lean()
      : memoryAnalyses.filter((entry) => entry.user === req.session.displayName).slice(0, 20);
    res.json(records);
  } catch (error) { next(error); }
});

app.post('/api/contact', auth, async (req, res, next) => {
  try {
    const email = safeText(req.body.email, 254, 'Email');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Please enter a valid email address.');
    const record = { user: req.session.displayName, email, role: safeText(req.body.role, 60, 'Role'), message: safeText(req.body.message, 2000, 'Message') };
    const saved = databaseReady ? await Message.create(record) : { _id: `memory-${Date.now()}`, ...record, createdAt: new Date() };
    if (!databaseReady) memoryMessages.unshift(saved);
    res.status(201).json({ id: saved._id, message: 'Message received.', storage: databaseReady ? 'mongodb' : 'temporary-memory' });
  } catch (error) { next(error); }
});

// Local production preview only. On Vercel, /public assets are served by its CDN.
if (!process.env.VERCEL) {
  const publicDirectory = path.resolve(process.cwd(), 'public');
  app.use(express.static(publicDirectory));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API route not found.' });
    return res.sendFile(path.join(publicDirectory, 'index.html'), (error) => {
      if (error && !res.headersSent) res.status(404).send('HiMRI frontend has not been built. Run npm run build first.');
    });
  });
}

app.use((error, _req, res, _next) => {
  console.error('HiMRI request failed:', error);
  res.status(400).json({ error: error.message || 'Request could not be processed.' });
});

export default app;
