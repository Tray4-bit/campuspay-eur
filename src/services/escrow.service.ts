import { Pool } from "pg";
import { db } from "@/prisma/db";
import { roundEur, withWalletLock } from "@/lib/fintech";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"]!,
});

export interface CreateEscrowInput {
  buyerId: string;
  skillId: string;
  idempotencyKey: string;
  co2SavedKg?: number;
}

export async function createEscrowExchange(input: CreateEscrowInput) {
  const { buyerId, skillId, idempotencyKey, co2SavedKg = 0 } = input;

  // 1. Проверка за idempotency (ако вече е обработен същият ключ)
  const existing = await db.orm.public.Exchanges
    .where({ idempotencyKey })
    .first();

  if (existing) {
    return { exchange: existing, idempotentReplay: true };
  }

  // 2. Заключване на портфейла на купувача в Redis
  return withWalletLock(buyerId, async () => {
    const buyer = await db.orm.public.Users
      .where({ id: buyerId })
      .first();

    if (!buyer) {
      throw new Error("USER_NOT_FOUND: Потребителят не е намерен.");
    }
    if (buyer.kycStatus !== "VERIFIED") {
      throw new Error(
        "KYC_REQUIRED: Завършете KYC верификацията на студентската си карта преди плащане."
      );
    }

    const skill = await db.orm.public.Skills
      .where({ id: skillId })
      .first();

    if (!skill || skill.status !== "ACTIVE") {
      throw new Error("SKILL_UNAVAILABLE: Услугата не е налична.");
    }
    if (skill.userId === buyerId) {
      throw new Error(
        "SELF_PURCHASE_FORBIDDEN: Не можете да закупите собствената си услуга."
      );
    }

    const amount = roundEur(Number(skill.priceEur));
    const buyerWallet = await db.orm.public.Wallets
      .where({ userId: buyerId })
      .first();

    if (!buyerWallet) {
      throw new Error("WALLET_NOT_FOUND: Портфейлът на купувача липсва.");
    }

    const availablePurchased = roundEur(Number(buyerWallet.purchasedEur));
    if (availablePurchased < amount) {
      throw new Error(
        `INSUFFICIENT_FUNDS: Недостатъчен баланс в purchased_eur (налични ${availablePurchased.toFixed(2)} EUR, нужни ${amount.toFixed(2)} EUR).`
      );
    }

    // 3. Атомарна SQL транзакция през pg Pool
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `
        UPDATE "wallets"
        SET
          "purchased_eur" = "purchased_eur" - $1,
          "locked_eur" = "locked_eur" + $1,
          "updated_at" = NOW()
        WHERE "user_id" = $2
        `,
        [amount, buyerId]
      );

      const inserted = await client.query(
        `
        INSERT INTO "exchanges" (
          "skill_id",
          "buyer_id",
          "seller_id",
          "amount_eur",
          "status",
          "co2_saved_kg",
          "idempotency_key"
        )
        VALUES ($1, $2, $3, $4, 'ESCROW_HELD', $5, $6)
        RETURNING *
        `,
        [skill.id, buyerId, skill.userId, amount, roundEur(co2SavedKg), idempotencyKey]
      );

      const exchange = inserted.rows[0];

      await client.query(
        `
        INSERT INTO "outbox_events" ("event_type", "payload", "processed")
        VALUES ('ESCROW_HELD', $1::jsonb, FALSE)
        `,
        [
          JSON.stringify({
            exchangeId: exchange.id,
            buyerId,
            sellerId: skill.userId,
            amountEur: amount,
          }),
        ]
      );

      await client.query("COMMIT");
      return { exchange, idempotentReplay: false };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  });
}

export async function completeEscrowExchange(
  exchangeId: string,
  actorUserId: string
) {
  const exchange = await db.orm.public.Exchanges
    .where({ id: exchangeId })
    .first();

  if (!exchange) {
    throw new Error("EXCHANGE_NOT_FOUND: Обменът не е намерен.");
  }
  if (exchange.status !== "ESCROW_HELD") {
    throw new Error(
      `INVALID_STATUS: Обменът вече е в статус ${exchange.status}.`
    );
  }
  if (exchange.buyerId !== actorUserId && exchange.sellerId !== actorUserId) {
    throw new Error("FORBIDDEN: Нямате права да потвърдите този обмен.");
  }

  const amount = roundEur(Number(exchange.amountEur));

  const firstLock =
    exchange.buyerId < exchange.sellerId ? exchange.buyerId : exchange.sellerId;
  const secondLock =
    firstLock === exchange.buyerId ? exchange.sellerId : exchange.buyerId;

  return withWalletLock(firstLock, () =>
    withWalletLock(secondLock, async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        await client.query(
          `
          UPDATE "wallets"
          SET "locked_eur" = "locked_eur" - $1, "updated_at" = NOW()
          WHERE "user_id" = $2
          `,
          [amount, exchange.buyerId]
        );

        await client.query(
          `
          UPDATE "wallets"
          SET "earned_eur" = "earned_eur" + $1, "updated_at" = NOW()
          WHERE "user_id" = $2
          `,
          [amount, exchange.sellerId]
        );

        const updatedRows = await client.query(
          `
          UPDATE "exchanges"
          SET "status" = 'COMPLETED', "completed_at" = NOW()
          WHERE "id" = $1
          RETURNING *
          `,
          [exchangeId]
        );

        await client.query(
          `
          INSERT INTO "outbox_events" ("event_type", "payload", "processed")
          VALUES ('ESCROW_COMPLETED', $1::jsonb, FALSE)
          `,
          [
            JSON.stringify({
              exchangeId: exchange.id,
              buyerId: exchange.buyerId,
              sellerId: exchange.sellerId,
              amountEur: amount,
            }),
          ]
        );

        await client.query("COMMIT");
        return updatedRows.rows[0];
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    })
  );
}
