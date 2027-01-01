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

const { db } = initAdmin();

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

module.exports = { admin, db, corsHeaders, handleOptions, checkAdmin };
