import admin from "firebase-admin";

let dbInstance;

export function getDb() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error("Missing FIREBASE_SERVICE_ACCOUNT");
    const serviceAccount = JSON.parse(raw);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  }

  if (!dbInstance) {
    dbInstance = admin.firestore();
  }
  return dbInstance;
}
