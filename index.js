
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import himriApplication from './server/index.js';

const app = express();
app.disable('x-powered-by');

// Vite production frontend directory
const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const publicDirectory = path.join(projectRoot, 'public');
const assetsDirectory = path.join(publicDirectory, 'assets');
const indexFile = path.join(publicDirectory, 'index.html');

function serveIndex(_req, res, next) {
  res.sendFile(indexFile, (error) => {
    if (!error) return;

    if (
      (error.code === 'ENOENT' || error.status === 404) &&
      !res.headersSent
    ) {
      return res.status(503).type('text/plain').send(
        'HiMRI frontend files are missing from this deployment. Check the Vite build output and Vercel function includeFiles configuration.'
      );
    }

    if (!res.headersSent) next(error);
  });
}

// Handle homepage and direct index.html requests
app.get(['/', '/index.html'], serveIndex);

// Serve Vite-generated JavaScript and CSS assets
app.get('/assets/*', (req, res, next) => {
  const requestedPath = String(req.params[0] || '');
  const assetPath = path.resolve(assetsDirectory, requestedPath);
  const assetPrefix = `${assetsDirectory}${path.sep}`;

  if (!assetPath.startsWith(assetPrefix)) {
    return res.status(400).type('text/plain').send(
      'Invalid asset path.'
    );
  }

  res.sendFile(
    assetPath,
    { maxAge: '1y', immutable: true },
    (error) => {
      if (!error) return;

      if (
        (error.code === 'ENOENT' || error.status === 404) &&
        !res.headersSent
      ) {
        return res.status(404).type('text/plain').send(
          'HiMRI asset not found.'
        );
      }

      if (!res.headersSent) next(error);
    }
  );
});

// Preserve existing API routes and middleware
app.use(himriApplication);

// React application fallback
app.get('*', (req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) {
    return res.status(404).json({
      error: 'API route not found.'
    });
  }

  return serveIndex(req, res, next);
});

export default app;
