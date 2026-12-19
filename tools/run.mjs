import admin from 'firebase-admin';
import { appendFileSync } from 'node:fs';
import { run } from './auto.mjs';

const sa = (() => { try { return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}'); } catch { return null; } })();
const fail = msg => { console.error('HIBA: ' + msg); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ❌ Auto tippek – hiba\n${msg}\n`); process.exit(1); };
if (!sa) fail('A FIREBASE_SERVICE_ACCOUNT titok nem érvényes JSON (a teljes letöltött .json fájl tartalmát kell bemásolni).');
if (!sa.project_id) fail('Hiányzik a FIREBASE_SERVICE_ACCOUNT titok (GitHub → Settings → Secrets and variables → Actions).');

admin.initializeApp({ credential: admin.credential.cert(sa) });
try {
  const r = await run(admin.firestore());
  console.log(JSON.stringify(r));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ✅ Auto tippek\n\`${JSON.stringify(r)}\`\n`);
  process.exit(0);
} catch (x) {
  fail(`${x.code || ''} ${x.message}`.trim());
}
