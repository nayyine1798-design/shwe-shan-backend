import { getDb } from "./_firebase.js";

export async function handler(event) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN || "*";
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": allowedOrigin,
  };

  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        ...headers,
        "Access-Control-Allow-Methods": "POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Signature",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const db = getDb();
    const payload = JSON.parse(event.body || "{}");

    // TODO: server.js ထဲက SLOT_SECRET_KEY verify, MOCK_PROVIDER check,
    // duplicate transaction ID check နဲ့ Firestore write logic ကို ဒီနေရာမှာ ထည့်ပါ။
    void db;
    void payload;

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message || "Internal error" }),
    };
  }
}