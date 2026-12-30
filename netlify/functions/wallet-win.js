const { db, admin, corsHeaders, handleOptions } = require('../lib/_db');
exports.handler = async (event) => {
  const opt = handleOptions(event); if (opt) return opt;
  const b = JSON.parse(event.body || '{}'), uid = String(b.uid || 'user_001').trim(), amt = Math.floor(Number(b.amount || 0));
  if (amt <= 0) return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ error: 'Invalid amount' }) };
  const ref = db.collection('wallets').doc(uid);
  const balance = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const next = (snap.exists ? Number(snap.data().balance || 0) : 0) + amt;
    tx.set(ref, { balance: next, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
    return next;
  });
  return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ ok: true, uid, balance }) };
};
