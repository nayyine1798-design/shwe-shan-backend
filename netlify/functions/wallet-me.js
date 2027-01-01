const { db, corsHeaders, handleOptions } = require('../lib/_db');

const headers = {
  ...corsHeaders,
  'Cache-Control': 'no-store'
};

exports.handler = async (event) => {
  const opt = handleOptions(event);
  if (opt) return opt;

  if (event.httpMethod && event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ ok: false, error: 'Method not allowed' })
    };
  }

  try {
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
