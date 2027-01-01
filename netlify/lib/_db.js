const admin = require('firebase-admin');
const firebaseLib = require('./_firebase');

function normalizePrivateKey(raw = '') {
  const trimmed = String(raw).trim().replace(/^"(.*)"$/s, '$1');
  return trimmed.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
}

function initAdmin() {
  if (firebaseLib && firebaseLib.admin && firebaseLib.db) {
    return { admin: firebaseLib.admin, db: firebaseLib.db };
  }

  if (!admin.apps.length) {
    const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
    const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
    const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY || '');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('Missing Firebase Admin environment variables');
    }

    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey })
    });
  }

  return { admin, db: admin.firestore() };
}

function getHeader(headers = {}, name) {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return String(v || '').trim();
  }
  return '';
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
  const expected = (process.env.ADMIN_API_KEY || '').trim();
  if (!expected) return false;
  const key = getHeader((e && e.headers) || {}, 'x-admin-key');
  return key === expected;
};

const db = new Proxy({}, {
  get(_, prop) {
    const instance = initAdmin().db;
    const value = instance[prop];
    return typeof value === 'function' ? value.bind(instance) : value;
  }
});

module.exports = { admin, db, corsHeaders, handleOptions, checkAdmin };
