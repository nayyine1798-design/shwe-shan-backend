const { db, admin, corsHeaders, handleOptions, checkAdmin } = require('../lib/_db');

exports.handler = async (event) => {
  const opt = handleOptions(event);
  if (opt) return opt;
  if (!checkAdmin(event)) {
    return { statusCode: 401, headers: corsHeaders, body: JSON.stringify({ error: 'Unauthorized' }) };
  }
  const { txId, action } = JSON.parse(event.body || '{}');
  const reqRef = db.collection('payment_requests').doc(String(txId || '').trim());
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
      tx.set(
        wRef,
        {
          balance: d.type === 'withdraw' ? Math.max(0, cur - Number(d.amount || 0)) : cur + Number(d.amount || 0),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
    tx.update(reqRef, { status: nextStatus, decidedAt: new Date().toISOString() });
    return { uid: d.uid, amount: d.amount, status: nextStatus };
  });
  return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ ok: true, txId, ...out }) };
};
