const { db, admin, corsHeaders, handleOptions, checkAdmin } = require('../lib/_db');

exports.handler = async (event) => {
  const opt = handleOptions(event);
  if (opt) return opt;

  if (!checkAdmin(event)) {
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Unauthorized' })
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid JSON body' })
    };
  }

  try {
    const { txId, action } = body || {};
    const cleanTxId = String(txId || '').trim();
    if (!cleanTxId) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing txId' })
      };
    }

    const reqRef = db.collection('payment_requests').doc(cleanTxId);
    const out = await db.runTransaction(async (tx) => {
      const s = await tx.get(reqRef);
      if (!s.exists) throw new Error('Not found');

      const d = s.data();
      if (d.status !== 'pending') throw new Error(`Already ${d.status}`);

      const nextStatus = action === 'reject' ? 'rejected' : 'approved';
      if (nextStatus === 'approved') {
        const wRef = db.collection('wallets').doc(String(d.uid || 'user_001'));
        const w = await tx.get(wRef);
        const cur = w.exists ? Number(w.data().balance || 0) : 0;
        const amt = Number(d.amount || 0);
        tx.set(
          wRef,
          {
            balance: d.type === 'withdraw' ? Math.max(0, cur - amt) : cur + amt,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }

      tx.update(reqRef, { status: nextStatus, decidedAt: new Date().toISOString() });
      return { uid: d.uid, amount: d.amount, status: nextStatus };
    });

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ ok: true, txId: cleanTxId, ...out })
    };
  } catch (e) {
    const msg = e.message || 'Internal error';
    const statusCode =
      msg === 'Not found' ? 404 : msg.startsWith('Already ') ? 409 : 500;
    return {
      statusCode,
      headers: corsHeaders,
      body: JSON.stringify({ error: msg })
    };
  }
};
