const { db, corsHeaders, handleOptions } = require('../lib/_db');

exports.handler = async (event) => {
  const opt = handleOptions(event);
  if (opt) return opt;

  try {
    const uid = ((event.queryStringParameters && event.queryStringParameters.uid) || 'user_001').trim();
    const snap = await db.collection('wallets').doc(uid).get();
    const balance = snap.exists ? Number(snap.data().balance || 0) : 0;
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ ok: true, uid, balance })
    };
  } catch (e) {
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: e.message })
    };
  }
};
