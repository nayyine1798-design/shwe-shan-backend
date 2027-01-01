const admin = require('firebase-admin');

function getDb() {
  if (!admin.apps.length) {
    const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
    const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
    const rawKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim().replace(/^"(.*)"$/s, '$1');
    const privateKey = rawKey.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('Missing Firebase Admin environment variables');
    }

    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey })
    });
  }
  return admin.firestore();
}

function getHeader(headers = {}, name) {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return String(v || '').trim();
  }
  return '';
}

exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-admin-key, X-Admin-Key'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  const expectedKey = (process.env.ADMIN_API_KEY || '').trim();
  const providedKey = getHeader(event.headers || {}, 'x-admin-key');

  if (!expectedKey || providedKey !== expectedKey) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'Unauthorized' }) };
  }

  try {
    const db = getDb();
    const status = (event.queryStringParameters && event.queryStringParameters.status) || 'pending';
    const snap = await db.collection('payment_requests').where('status', '==', status).limit(50).get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, items }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
  }
};
