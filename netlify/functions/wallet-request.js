const { db, admin, corsHeaders, handleOptions } = require('../lib/_db');

exports.handler = async (event) => {
  const opt = handleOptions(event);
  if (opt) return opt;

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const b = JSON.parse(event.body || '{}');
    const type = b.type === 'withdraw' ? 'withdraw' : 'deposit';
    const amount = Math.floor(Number(b.amount || 0));

    if (amount < 1000) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Invalid amount' })
      };
    }

    const doc = await db.collection('payment_requests').add({
      uid: String(b.uid || 'user_001').trim(),
      type,
      channel: String(b.channel || 'KPay').trim(),
      amount,
      ref: String(b.ref || '').trim(),
      phone: String(b.phone || '').trim(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      serverTs: admin.firestore.FieldValue.serverTimestamp()
    });

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ ok: true, id: doc.id, status: 'pending' })
    };
  } catch (e) {
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: e.message || 'Internal error' })
    };
  }
};
