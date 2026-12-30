const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n')
    })
  });
}
const db = admin.firestore();
const corsHeaders = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, x-admin-key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const handleOptions = (e) => e.httpMethod === 'OPTIONS' ? { statusCode: 204, headers: corsHeaders, body: '' } : null;
const checkAdmin = (e) => Boolean(process.env.ADMIN_API_KEY && (e.headers['x-admin-key'] || e.headers['X-Admin-Key'] || '') === process.env.ADMIN_API_KEY);
module.exports = { db, admin, corsHeaders, handleOptions, checkAdmin };
