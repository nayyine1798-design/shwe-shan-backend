const { db, corsHeaders, handleOptions } = require('./_db');
exports.handler = async (event) => {
  const opt = handleOptions(event); if (opt) return opt;
  const uid = ((event.queryStringParameters && event.queryStringParameters.uid) || 'user_001').trim();
  const snap = await db.collection('wallets').doc(uid).get();
  return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ ok: true, uid, balance: snap.exists ? Number(snap.data().balance || 0) : 0 }) };
};
