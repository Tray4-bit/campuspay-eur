import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { z } from "zod";
import { roundEur, withWalletLock } from "@/lib/fintech";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"]!,
});

const topupSchema = z.object({
  userId: z.string().uuid(),
  amountEur: z.number().positive().max(10000),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = topupSchema.parse(body);
    const amount = roundEur(parsed.amountEur);

    if (amount < 5) {
      return NextResponse.json(
        { error: "Минималната сума за зареждане е €5.00." },
        { status: 400 }
      );
    }

    const userRes = await pool.query(
      `SELECT id, kyc_status FROM users WHERE id = $1`,
      [parsed.userId]
    );
    if (userRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Потребителят не е намерен." },
        { status: 404 }
      );
    }
    if (userRes.rows[0].kyc_status !== "VERIFIED") {
      return NextResponse.json(
        {
          error:
            "KYC_REQUIRED: Завършете KYC верификацията преди зареждане на средства.",
        },
        { status: 403 }
      );
    }

    const updatedWallet = await withWalletLock(parsed.userId, async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const walletRes = await client.query(
          `
          UPDATE wallets
          SET purchased_eur = purchased_eur + $1, updated_at = NOW()
          WHERE user_id = $2
          RETURNING currency, earned_eur, purchased_eur, locked_eur, updated_at
          `,
          [amount, parsed.userId]
        );

        await client.query(
          `
          INSERT INTO outbox_events (event_type, payload)
          VALUES ('WALLET_TOPPED_UP', $1::jsonb)
          `,
          [JSON.stringify({ userId: parsed.userId, amountEur: amount })]
        );

        await client.query("COMMIT");
        return walletRes.rows[0];
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    });

    return NextResponse.json({ wallet: updatedWallet }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при зареждане на средства.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
