import crypto from "crypto";
import admin from "firebase-admin";
import { getDb } from "../lib/_firebase.js";

function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getHeader(headers = {}, name) {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return String(v ?? "");
  }
  return "";
}

function normalizePayload(raw = {}) {
  const txId = String(
    raw.transaction_id ?? raw.tx_id ?? raw.txn_id ?? raw.id ?? ""
  ).trim();

  const playerId = String(
    raw.player_id ?? raw.user_id ?? raw.member_id ?? raw.guestId ?? ""
  ).trim();

  const type = String(raw.type ?? raw.action ?? "")
    .trim()
    .toLowerCase();

  const rawAmount = Number(
    raw.amount ?? raw.bet_amount ?? raw.win_amount ?? 0
  );

  const gameCode = String(
    raw.game_code ?? raw.gameCode ?? raw.game_id ?? ""
  ).trim();

  const provider = String(
    raw.provider ?? raw.provider_code ?? raw.providerName ?? ""
  ).trim();

  const roundId = String(
    raw.round_id ?? raw.roundId ?? raw.round ?? ""
  ).trim();

  return { txId, playerId, type, rawAmount, gameCode, provider, roundId };
}

function computeDelta(type, rawAmount) {
  if (!Number.isFinite(rawAmount)) {
    return { valid: false, error: "INVALID_AMOUNT" };
  }

  // Debit / Bet types subtract balance; Credit / Win / Refund types add balance.
  if (["debit", "bet", "stake", "withdraw"].includes(type)) {
    const absAmount = Math.abs(rawAmount);
    return { valid: true, delta: -absAmount, recordedAmount: -absAmount };
  }

  if (["credit", "win", "payout", "refund", "deposit"].includes(type)) {
    if (rawAmount === 0) {
      return { valid: true, delta: 0, recordedAmount: 0 };
    }
    const absAmount = Math.abs(rawAmount);
    return { valid: true, delta: absAmount, recordedAmount: absAmount };
  }

  // Fallback if caller sends signed amount directly
  return { valid: true, delta: rawAmount, recordedAmount: rawAmount };
}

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
        "Access-Control-Allow-Headers":
          "Content-Type,Authorization,X-Signature,x-slot-secret",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  try {
    // 1. Verify SLOT_SECRET_KEY via x-slot-secret header
    const expectedSecret = process.env.SLOT_SECRET_KEY || "";
    const providedSecret = getHeader(event.headers, "x-slot-secret");

    if (!expectedSecret || !timingSafeEqualStr(providedSecret, expectedSecret)) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({ code: "INVALID_SIGNATURE", error: "Unauthorized" }),
      };
    }

    // 2. Parse & normalize payload
    const rawPayload = JSON.parse(event.body || "{}");
    const { txId, playerId, type, rawAmount, gameCode, provider, roundId } =
      normalizePayload(rawPayload);

    if (!txId || !playerId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          code: "INVALID_PAYLOAD",
          error: "transaction_id and player_id are required",
        }),
      };
    }

    const deltaCheck = computeDelta(type, rawAmount);
    if (!deltaCheck.valid) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ code: deltaCheck.error, error: "Invalid amount" }),
      };
    }

    const isMockProvider =
      String(process.env.MOCK_PROVIDER || "false").toLowerCase() === "true";

    const db = getDb();
    const txRef = db.collection("slot_transactions").doc(txId);
    const userRef = db.collection("users").doc(playerId);

    // 3. Atomic Firestore transaction with idempotency & balance check
    const result = await db.runTransaction(async (t) => {
      const txSnap = await t.get(txRef);
      if (txSnap.exists) {
        const existing = txSnap.data() || {};
        return {
          statusCode: 200,
          body: {
            code: "OK",
            ok: true,
            duplicate: true,
            tx_id: txId,
            player_id: playerId,
            balance: Number(existing.balance_after ?? 0),
          },
        };
      }

      const userSnap = await t.get(userRef);
      const currentBalance = userSnap.exists
        ? Number(userSnap.data()?.balance ?? 0)
        : 0;

      const nextBalance = currentBalance + deltaCheck.delta;
      if (nextBalance < 0) {
        return {
          statusCode: 409,
          body: {
            code: "INSUFFICIENT_BALANCE",
            ok: false,
            balance: currentBalance,
          },
        };
      }

      const now = admin.firestore.FieldValue.serverTimestamp();

      t.set(
        userRef,
        {
          balance: nextBalance,
          guestId: userSnap.data()?.guestId ?? playerId,
          updatedAt: now,
        },
        { merge: true }
      );

      t.set(txRef, {
        tx_id: txId,
        player_id: playerId,
        type: type || (deltaCheck.delta < 0 ? "debit" : "credit"),
        amount: deltaCheck.recordedAmount,
        balance_before: currentBalance,
        balance_after: nextBalance,
        game_code: gameCode,
        provider: isMockProvider ? provider || "mock" : provider,
        round_id: roundId,
        createdAt: now,
      });

      return {
        statusCode: 200,
        body: {
          code: "OK",
          ok: true,
          duplicate: false,
          tx_id: txId,
          player_id: playerId,
          balance_before: currentBalance,
          balance: nextBalance,
        },
      };
    });

    return {
      statusCode: result.statusCode,
      headers,
      body: JSON.stringify(result.body),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message || "Internal error" }),
    };
  }
}
