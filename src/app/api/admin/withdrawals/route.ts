import { verifyAdminRequest } from "@/lib/admin-auth";
import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { z } from "zod";
import { withWalletLock } from "@/lib/fintech";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"]!,
});

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const res = await pool.query(`
      SELECT
        w.id,
        w.user_id,
        w.amount_eur,
        w.fee_amount,
        w.payout_amount,
        w.status,
        w.admin_note,
        w.requested_at,
        w.resolved_at,
        u.full_name,
        u.email,
        u.faculty
      FROM withdrawal_requests w
      JOIN users u ON u.id = w.user_id
      ORDER BY
        CASE WHEN w.status = 'PENDING' THEN 0 ELSE 1 END,
        w.requested_at DESC
      LIMIT 30
    `);

    return NextResponse.json({ withdrawals: res.rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Грешка при зареждане.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

const resolveSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(["APPROVED", "REJECTED"]),
  adminNote: z.string().max(300).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const auth = await verifyAdminRequest(req, body?.adminEmail);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const { requestId, action, adminNote } = resolveSchema.parse(body);

    const reqRes = await pool.query(
      `SELECT id, user_id, amount_eur, status FROM withdrawal_requests WHERE id = $1`,
      [requestId]
    );

    if (reqRes.rows.length === 0) {
      return NextResponse.json({ error: "Заявката не е намерена." }, { status: 404 });
    }

    const withdrawal = reqRes.rows[0];
    if (withdrawal.status !== "PENDING") {
      return NextResponse.json(
        { error: "Заявката вече е обработена." },
        { status: 400 }
      );
    }

    const updated = await withWalletLock(withdrawal.user_id, async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const updRes = await client.query(
          `
          UPDATE withdrawal_requests
          SET status = $1, admin_note = $2, resolved_at = NOW()
          WHERE id = $3 AND status = 'PENDING'
          RETURNING *
          `,
          [action, adminNote || null, requestId]
        );

        if (updRes.rows.length === 0) {
          throw new Error("Заявката вече е обработена от друг администратор.");
        }

        // При отхвърляне връщаме заявената сума обратно в earned_eur
        if (action === "REJECTED") {
          await client.query(
            `
            UPDATE wallets
            SET earned_eur = earned_eur + $1, updated_at = NOW()
            WHERE user_id = $2
            `,
            [withdrawal.amount_eur, withdrawal.user_id]
          );
        }

        await client.query(
          `
          INSERT INTO outbox_events (event_type, payload)
          VALUES ($1, $2::jsonb)
          `,
          [
            action === "APPROVED" ? "WITHDRAWAL_APPROVED" : "WITHDRAWAL_REJECTED",
            JSON.stringify({
              requestId,
              userId: withdrawal.user_id,
              amountEur: Number(withdrawal.amount_eur),
              adminNote: adminNote || null,
            }),
          ]
        );

        await client.query("COMMIT");
        return updRes.rows[0];
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    });

    return NextResponse.json({ withdrawal: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Грешка при обработка.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
