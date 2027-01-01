const admin = require('firebase-admin');

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-admin-key, X-Admin-Key',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Cache-Control': 'no-store'
};

function getDb() {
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
  return admin.firestore();
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod && event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ ok: false, error: 'Method not allowed' })
    };
  }

  try {
    const db = getDb();
    const rawUid = (event.queryStringParameters && event.queryStringParameters.uid) || 'user_001';
    const uid = String(rawUid).trim().slice(0, 64) || 'user_001';

    const snap = await db.collection('wallets').doc(uid).get();
    const data = snap.exists ? snap.data() || {} : {};
    const balance = Number(data.balance || 0);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        uid,
        exists: snap.exists,
        balance: Number.isFinite(balance) ? balance : 0
      })
    };
  } catch (e) {
    console.error('wallet-me error:', e);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ ok: false, error: e.message || 'Internal server error' })
    };
  }
};
