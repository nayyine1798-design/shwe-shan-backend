const admin = require('firebase-admin');

let db = null;
let initError = null;

try {
  if (!admin.apps.length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const rawKey = process.env.FIREBASE_PRIVATE_KEY || '';
    const privateKey = rawKey.includes('\\n') ? rawKey.replace(/\\n/g, '\n') : rawKey;

    if (projectId && clientEmail && privateKey) {
      admin.initializeApp({
        credential: admin.credential.cert({ projectId, clientEmail, privateKey })
      });
    } else {
      admin.initializeApp();
    }
  }
  db = admin.firestore();
} catch (err) {
  initError = err;
}

const corsHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-admin-key, X-Admin-Key',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

const handleOptions = (e) =>
  e && e.httpMethod === 'OPTIONS'
    ? { statusCode: 204, headers: corsHeaders, body: '' }
    : null;

const checkAdmin = (e) => {
  const h = (e && e.headers) || {};
  const key = h['x-admin-key'] || h['X-Admin-Key'] || '';
  return Boolean(process.env.ADMIN_API_KEY && key === process.env.ADMIN_API_KEY);
};

module.exports = { db, admin, initError, corsHeaders, handleOptions, checkAdmin };
