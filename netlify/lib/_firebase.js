const admin = require('firebase-admin');

let dbInstance;

function normalizePrivateKey(raw = '') {
  const trimmed = String(raw).trim().replace(/^"(.*)"$/s, '$1');
  return trimmed.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
}

function getHeader(headers = {}, name) {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return String(v || '').trim();
  }
  return '';
}

function initAdmin() {
  if (!admin.apps.length) {
    const rawJson = (
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      process.env.FIREBASE_SERVICE_ACCOUNT ||
      ''
    ).trim();

    if (rawJson) {
      const serviceAccount = JSON.parse(rawJson);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
      });
    } else {
      const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
      const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
      const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY || '');

      if (!projectId || !clientEmail || !privateKey) {
        throw new Error('Missing Firebase service account environment variables');
      }

      admin.initializeApp({
        credential: admin.credential.cert({ projectId, clientEmail, privateKey })
      });
    }
  }

  if (!dbInstance) {
    dbInstance = admin.firestore();
  }
  return dbInstance;
}

const db = new Proxy(
  {},
  {
    get(_target, prop) {
      const instance = initAdmin();
      const value = instance[prop];
      return typeof value === 'function' ? value.bind(instance) : value;
    }
  }
);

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
  const expected = (process.env.ADMIN_API_KEY || '').trim();
  if (!expected) return false;
  const key = getHeader((e && e.headers) || {}, 'x-admin-key');
  return key === expected;
};

module.exports = { admin, db, getDb: initAdmin, corsHeaders, handleOptions, checkAdmin };
