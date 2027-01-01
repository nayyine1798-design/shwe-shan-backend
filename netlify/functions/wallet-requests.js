const { db, corsHeaders, handleOptions } = require('../lib/_db');

exports.handler = async (event) => {
  const opt = handleOptions(event);
  if (opt) return opt;

  try {
    const uid = ((event.queryStringParameters && event.queryStringParameters.uid) || 'user_001').trim();
    const snap = await db
      .collection('payment_requests')
      .where('uid', '==', uid)
      .limit(25)
      .get();

    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ ok: true, items })
    };
  } catch (e) {
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: e.message || 'Internal error' })
    };
  }
};
