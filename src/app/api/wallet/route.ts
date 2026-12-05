import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"]!,
});

export async function GET(req: NextRequest) {
  const email =
    req.nextUrl.searchParams.get("email") || "elena.t@university.edu";

  try {
    const userRes = await pool.query(
      `SELECT id, full_name, email, faculty, kyc_status, trust_score FROM users WHERE email = $1`,
      [email]
    );

    if (userRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Потребителят не е намерен." },
        { status: 404 }
      );
    }

    const user = userRes.rows[0];

    const [walletRes, exchangesRes, withdrawalsRes, ledgerRes] = await Promise.all([
      pool.query(
        `SELECT currency, earned_eur, purchased_eur, locked_eur, updated_at FROM wallets WHERE user_id = $1`,
        [user.id]
      ),
      pool.query(
        `
        SELECT
          e.id,
          e.amount_eur,
          e.status,
          e.co2_saved_kg,
          e.created_at,
          e.completed_at,
          e.buyer_id,
          e.seller_id,
          s.title AS skill_title,
          buyer.full_name AS buyer_name,
          seller.full_name AS seller_name
        FROM exchanges e
        JOIN skills s ON s.id = e.skill_id
        JOIN users buyer ON buyer.id = e.buyer_id
        JOIN users seller ON seller.id = e.seller_id
        WHERE e.buyer_id = $1 OR e.seller_id = $1
        ORDER BY e.created_at DESC
        LIMIT 10
        `,
        [user.id]
      ),
      pool.query(
        `
        SELECT id, amount_eur, fee_amount, payout_amount, status, requested_at
        FROM withdrawal_requests
        WHERE user_id = $1
        ORDER BY requested_at DESC
        LIMIT 10
        `,
        [user.id]
      ),
      pool.query(
        `
        SELECT id, event_type, payload, created_at
        FROM outbox_events
        WHERE payload->>'userId' = $1
           OR payload->>'buyerId' = $1
           OR payload->>'sellerId' = $1
        ORDER BY created_at DESC
        LIMIT 15
        `,
        [user.id]
      ),
    ]);

    return NextResponse.json({
      user,
      wallet: walletRes.rows[0],
      exchanges: exchangesRes.rows,
      withdrawals: withdrawalsRes.rows,
      ledger: ledgerRes.rows,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при зареждане на портфейла.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
