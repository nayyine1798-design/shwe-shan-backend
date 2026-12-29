import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "crypto";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Missing FIREBASE_SERVICE_ACCOUNT env var");
  process.exit(1);
}

initializeApp({
  credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
});
const db = getFirestore();

const app = express();
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || "*" }));

// Raw body ကို signature စစ်ဖို့ သိမ်းထားမယ်
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString("utf8");
    }
  })
);

const SECRET = process.env.SLOT_SECRET_KEY || "dev-secret-change-me";
const MOCK_MODE = process.env.MOCK_PROVIDER === "true";

function signPayload(rawStr) {
  return crypto.createHmac("sha256", SECRET).update(rawStr).digest("hex");
}

function verifySig(req) {
  if (MOCK_MODE && req.header("X-Bypass-Mock") === "1") return true;
  const sig = req.header("X-Signature") || "";
  const expected = signPayload(req.rawBody || JSON.stringify(req.body || {}));
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, mockMode: MOCK_MODE });
});

// 1) Launch Game Endpoint
app.post("/api/slot/launch", async (req, res) => {
  try {
    const { guestId, provider = "mock", gameCode = "FORTUNE_KING" } = req.body || {};
    if (!guestId) return res.status(400).json({ ok: false, error: "missing_guestId" });

    const userRef = db.collection("guest_accounts").doc(String(guestId));
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
      await userRef.set({
        guestId: String(guestId),
        balance: 10000,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    if (MOCK_MODE) {
      const sessionId = "sess_" + crypto.randomBytes(6).toString("hex");
      const baseUrl = process.env.MOCK_GAME_URL || "https://example.com/mock-slot";
      const sep = baseUrl.includes("?") ? "&" : "?";
      const gameUrl = `${baseUrl}${sep}guestId=${encodeURIComponent(guestId)}&provider=${encodeURIComponent(provider)}&gameCode=${encodeURIComponent(gameCode)}&sessionId=${sessionId}`;
      return res.json({ ok: true, mock: true, sessionId, gameUrl });
    }

    const payload = {
      operator_code: process.env.SLOT_OPERATOR_CODE,
      player_id: String(guestId),
      provider: String(provider),
      game_code: String(gameCode),
      currency: "MMK",
      timestamp: Date.now()
    };
    const raw = JSON.stringify(payload);
    const resp = await fetch(`${process.env.SLOT_API_BASE}/launch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Signature": signPayload(raw)
      },
      body: raw
    });
    const data = await resp.json();
    if (!resp.ok || !data.game_url) {
      return res.status(502).json({ ok: false, error: "provider_launch_failed" });
    }
    return res.json({ ok: true, gameUrl: data.game_url, sessionId: data.session_id || "" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, error: "launch_error" });
  }
});

// 2) Webhook Callback (Bet / Win / Refund) with Idempotency + Atomic Transaction
app.post("/api/slot/callback", async (req, res) => {
  if (!verifySig(req)) {
    return res.status(401).json({ code: "INVALID_SIGNATURE" });
  }

  const { tx_id, type, player_id, amount = 0, round_id = "", provider = "", game_code = "" } = req.body || {};
  if (!tx_id || !player_id || !type) {
    return res.status(400).json({ code: "INVALID_PAYLOAD" });
  }

  const txRef = db.collection("slot_transactions").doc(String(tx_id));
  const userRef = db.collection("guest_accounts").doc(String(player_id));

  try {
    const result = await db.runTransaction(async (t) => {
      const existingTx = await t.get(txRef);
      const userSnap = await t.get(userRef);
      if (!userSnap.exists) return { code: "PLAYER_NOT_FOUND", balance: 0 };

      const currentBalance = Number(userSnap.data().balance || 0);
      if (existingTx.exists) {
        return { code: "OK", balance: currentBalance, duplicate: true };
      }

      const amt = Number(amount || 0);
      if (!Number.isFinite(amt) || amt < 0) {
        return { code: "INVALID_AMOUNT", balance: currentBalance };
      }

      let nextBalance = currentBalance;
      if (type === "bet") {
        if (currentBalance < amt) return { code: "INSUFFICIENT_BALANCE", balance: currentBalance };
        nextBalance = currentBalance - amt;
      } else if (type === "win" || type === "refund") {
        nextBalance = currentBalance + amt;
      } else {
        return { code: "UNSUPPORTED_TYPE", balance: currentBalance };
      }

      t.update(userRef, {
        balance: nextBalance,
        updatedAt: FieldValue.serverTimestamp()
      });

      t.set(txRef, {
        tx_id: String(tx_id),
        round_id: String(round_id),
        provider: String(provider),
        game_code: String(game_code),
        player_id: String(player_id),
        type,
        amount: amt,
        balance_before: currentBalance,
        balance_after: nextBalance,
        createdAt: FieldValue.serverTimestamp()
      });

      return { code: "OK", balance: nextBalance };
    });

    if (result.code === "INSUFFICIENT_BALANCE") {
      return res.status(200).json({ code: "INSUFFICIENT_BALANCE", balance: result.balance });
    }
    if (result.code !== "OK") {
      return res.status(400).json({ code: result.code, balance: result.balance });
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ code: "INTERNAL_ERROR" });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Slot backend listening on :${port}`));