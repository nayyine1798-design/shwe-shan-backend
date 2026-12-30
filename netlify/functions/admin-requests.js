const fb = require('./_firebase');
const db = fb.db || (typeof fb.getDb === 'function' ? fb.getDb() : (fb.admin ? fb.admin.firestore() : null));

exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-admin-key'
  };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  const key = event.headers['x-admin-key'] || event.headers['X-Admin-Key'] || '';
  if (!process.env.ADMIN_API_KEY || key !== process.env.ADMIN_API_KEY) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'Unauthorized' }) };
  }
  if (!db) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Firestore db not exported from _firebase.js' }) };
  }
  try {
    const status = (event.queryStringParameters && event.queryStringParameters.status) || 'pending';
    const snap = await db.collection('payment_requests').where('status', '==', status).limit(50).get();
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, items }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
  }
};
