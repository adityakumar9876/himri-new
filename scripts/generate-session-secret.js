import crypto from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(here, '../server/session-secret.generated.js');
const secret = process.env.HIMRI_SESSION_SECRET || crypto.randomBytes(48).toString('base64url');
const source = `// Generated during prebuild/predev. Do not commit or expose this value.\nexport const SESSION_SECRET = ${JSON.stringify(secret)};\n`;
writeFileSync(target, source, { mode: 0o600 });
console.log('HiMRI deployment session secret prepared.');
