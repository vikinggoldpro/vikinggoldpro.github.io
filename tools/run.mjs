import admin from 'firebase-admin';
import { run } from './auto.mjs';
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!sa.project_id) { console.error('Hiányzik a FIREBASE_SERVICE_ACCOUNT titok (GitHub → Settings → Secrets).'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(sa) });
console.log(JSON.stringify(await run(admin.firestore())));
process.exit(0);
