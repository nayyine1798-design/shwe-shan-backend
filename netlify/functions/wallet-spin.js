const { db, admin, corsHeaders, handleOptions } = require('../lib/_db');
exports.handler = async (event) => {
  const opt = handleOptions(event); if (opt) return opt;
  const b = JSON.parse(event.body || '{}'), uid = String(b.uid || 'user_001').trim(), bet = Math.floor(Number(b.bet || 0));
  if (bet < 100) return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ error: 'Invalid bet' }) };
  const ref = db.collection('wallets').doc(uid);
  const balance = await db.runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).exists ? Number((await tx.get(ref)).data().balance || 0) : 0;
    if (cur < bet) throw new Error('Insufficient balance');
    tx.set(ref, { balance: cur - bet, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
    return cur - bet;
  });
  return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ ok: true, uid, balance }) };
};
