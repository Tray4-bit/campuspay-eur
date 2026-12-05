import { Pool } from "pg";
import { db } from "@/prisma/db";
import {
  calculateWithdrawalBreakdown,
  roundEur,
  withWalletLock,
} from "@/lib/fintech";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"]!,
});

export interface CreateWithdrawalInput {
  userId: string;
  amountEur: number;
  idempotencyKey: string;
  minWithdrawalEur?: number;
}

export async function createWithdrawalRequest(input: CreateWithdrawalInput) {
  const { userId, amountEur, idempotencyKey, minWithdrawalEur = 10 } = input;

  const existing = await db.orm.public.WithdrawalRequests
    .where({ idempotencyKey })
    .first();

  if (existing) {
    return { withdrawal: existing, idempotentReplay: true };
  }

  const breakdown = calculateWithdrawalBreakdown(amountEur);
  if (breakdown.amountEur < minWithdrawalEur) {
    throw new Error(
      `MIN_AMOUNT: Минималната сума за теглене е ${minWithdrawalEur.toFixed(2)} EUR.`
    );
  }

  return withWalletLock(userId, async () => {
    const user = await db.orm.public.Users
      .where({ id: userId })
      .first();

    if (!user) {
      throw new Error("USER_NOT_FOUND: Потребителят не е намерен.");
    }
    if (user.kycStatus !== "VERIFIED") {
      throw new Error(
        "KYC_REQUIRED: Тегленето на средства е разрешено само след одобрена KYC верификация."
      );
    }

    const wallet = await db.orm.public.Wallets
      .where({ userId })
      .first();

    if (!wallet) {
      throw new Error("WALLET_NOT_FOUND: Портфейлът не е намерен.");
    }

    const availableEarned = roundEur(Number(wallet.earnedEur));
    if (availableEarned < breakdown.amountEur) {
      throw new Error(
        `INSUFFICIENT_EARNED: Недостатъчен спечелен баланс в earned_eur (налични ${availableEarned.toFixed(2)} EUR, заявени ${breakdown.amountEur.toFixed(2)} EUR).`
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `
        UPDATE "wallets"
        SET "earned_eur" = "earned_eur" - $1, "updated_at" = NOW()
        WHERE "user_id" = $2
        `,
        [breakdown.amountEur, userId]
      );

      const inserted = await client.query(
        `
        INSERT INTO "withdrawal_requests" (
          "user_id",
          "amount_eur",
          "fee_amount",
          "payout_amount",
          "status",
          "idempotency_key"
        )
        VALUES ($1, $2, $3, $4, 'PENDING', $5)
        RETURNING *
        `,
        [
          userId,
          breakdown.amountEur,
          breakdown.feeAmount,
          breakdown.payoutAmount,
          idempotencyKey,
        ]
      );

      const request = inserted.rows[0];

      await client.query(
        `
        INSERT INTO "outbox_events" ("event_type", "payload", "processed")
        VALUES ('WITHDRAWAL_REQUESTED', $1::jsonb, FALSE)
        `,
        [
          JSON.stringify({
            requestId: request.id,
            userId,
            amountEur: breakdown.amountEur,
            feeAmount: breakdown.feeAmount,
            payoutAmount: breakdown.payoutAmount,
          }),
        ]
      );

      await client.query("COMMIT");
      return { withdrawal: request, idempotentReplay: false };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  });
}
