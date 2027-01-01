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
    const uid = String(b.uid || 'user_001').trim();
    const bet = Math.floor(Number(b.bet || 0));

    if (bet < 100) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Invalid bet' })
      };
    }

    const ref = db.collection('wallets').doc(uid);
    const balance = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists ? Number((snap.data() || {}).balance || 0) : 0;
      if (cur < bet) {
        throw new Error('Insufficient balance');
      }
      const nextBalance = cur - bet;
      tx.set(
        ref,
        {
          balance: nextBalance,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
      );
      return nextBalance;
    });

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ ok: true, uid, balance })
    };
  } catch (e) {
    const msg = e.message || 'Internal error';
    const statusCode = msg === 'Insufficient balance' ? 400 : 500;
    return {
      statusCode,
      headers: corsHeaders,
      body: JSON.stringify({ error: msg })
    };
  }
};
