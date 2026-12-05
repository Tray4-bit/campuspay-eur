import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyAdminRequest } from "@/lib/admin-auth";

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const [usersRes, outboxRes, docsRes] = await Promise.all([
      db.query(`
        SELECT id, full_name, email, university_code, faculty, kyc_status, kyc_rejection_reason, role, created_at
        FROM users
        WHERE role != 'ADMIN'
        ORDER BY
          CASE WHEN kyc_status = 'PENDING' THEN 0 ELSE 1 END,
          created_at DESC
      `),
      db.query(`
        SELECT id, event_type, payload, processed, created_at
        FROM outbox_events
        ORDER BY created_at DESC
        LIMIT 20
      `),
      db.query(`
        SELECT d.id, d.user_id, d.university_code, d.faculty, d.doc_type,
               d.file_name, d.file_size_bytes, d.status, d.review_note,
               d.uploaded_at, d.reviewed_at, u.full_name, u.email
        FROM kyc_documents d
        JOIN users u ON u.id = d.user_id
        ORDER BY d.uploaded_at DESC
        LIMIT 25
      `),
    ]);

    return NextResponse.json({
      users: usersRes.rows,
      outboxEvents: outboxRes.rows,
      kycDocuments: docsRes.rows,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Грешка при зареждане.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

const kycSchema = z.object({
  userId: z.string().uuid(),
  kycStatus: z.enum(["VERIFIED", "REJECTED", "PENDING"]),
  reason: z.string().max(300).optional(),
  adminEmail: z.string().email().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const auth = await verifyAdminRequest(req, body?.adminEmail);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { userId, kycStatus, reason } = kycSchema.parse(body);
    const cleanReason =
      kycStatus === "REJECTED"
        ? (reason || "Невалиден или нечетлив студентски документ.").trim()
        : null;

    const client = await db.connect();
    try {
      await client.query("BEGIN");

      const updRes = await client.query(
        `
        UPDATE users
        SET kyc_status = $1, kyc_rejection_reason = $2
        WHERE id = $3
        RETURNING id, full_name, email, kyc_status, kyc_rejection_reason
        `,
        [kycStatus, cleanReason, userId]
      );

      if (updRes.rows.length === 0) {
        throw new Error("Потребителят не е намерен.");
      }

      const docStatus =
        kycStatus === "VERIFIED"
          ? "APPROVED"
          : kycStatus === "REJECTED"
          ? "REJECTED"
          : "SUBMITTED";

      await client.query(
        `
        UPDATE kyc_documents
        SET status = $1, review_note = $2, reviewed_at = NOW()
        WHERE user_id = $3 AND status = 'SUBMITTED'
        `,
        [docStatus, cleanReason, userId]
      );

      await client.query(
        `INSERT INTO outbox_events (event_type, payload) VALUES ('KYC_STATUS_UPDATED', $1::jsonb)`,
        [JSON.stringify({ userId, kycStatus, reason: cleanReason, reviewedBy: auth.adminEmail })]
      );

      await client.query("COMMIT");
      return NextResponse.json({ user: updRes.rows[0] });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Грешка при обновяване на KYC.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
