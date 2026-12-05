import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { db } from "@/lib/db";

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const MAX_BYTES = 5 * 1024 * 1024;
const STORAGE_DIR = path.join(process.cwd(), "storage", "kyc-docs");

export async function GET(req: NextRequest) {
  try {
    const email = req.nextUrl.searchParams.get("email")?.trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "Липсва имейл." }, { status: 400 });
    }

    const res = await db.query(
      `
      SELECT d.id, d.university_code, d.faculty, d.doc_type, d.file_name,
             d.mime_type, d.file_size_bytes, d.status, d.review_note,
             d.uploaded_at, d.reviewed_at
      FROM kyc_documents d
      JOIN users u ON u.id = d.user_id
      WHERE LOWER(u.email) = $1
      ORDER BY d.uploaded_at DESC
      `,
      [email]
    );

    return NextResponse.json({ documents: res.rows });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при зареждане на документите.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const email = String(formData.get("email") || "").trim().toLowerCase();
    const docType = String(formData.get("docType") || "STUDENT_ID").trim();
    const file = formData.get("file");

    if (!email) {
      return NextResponse.json({ error: "Липсва потребителски имейл." }, { status: 400 });
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Прикачете студентски документ (PDF, PNG, JPG или WEBP)." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIMES.has(file.type)) {
      return NextResponse.json(
        { error: "Неподдържан формат. Разрешени са PDF, PNG, JPG и WEBP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Файлът надвишава максималния размер от 5 MB." },
        { status: 400 }
      );
    }

    const userRes = await db.query(
      `SELECT id, email, full_name, university_code, faculty FROM users WHERE LOWER(email) = $1`,
      [email]
    );

    if (userRes.rows.length === 0) {
      return NextResponse.json({ error: "Потребителят не е намерен." }, { status: 404 });
    }

    const user = userRes.rows[0];
    const ext = path.extname(file.name).slice(0, 10) || ".bin";
    const safeName = `${user.id}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    await fs.mkdir(STORAGE_DIR, { recursive: true });
    const fullPath = path.join(STORAGE_DIR, safeName);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(fullPath, buffer);

    const client = await db.connect();
    try {
      await client.query("BEGIN");

      const docRes = await client.query(
        `
        INSERT INTO kyc_documents (
          user_id, university_code, faculty, doc_type, file_name,
          mime_type, file_size_bytes, storage_path, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SUBMITTED')
        RETURNING id, university_code, faculty, doc_type, file_name, file_size_bytes, status, uploaded_at
        `,
        [
          user.id,
          user.university_code || "SU",
          user.faculty || "ФМИ",
          docType,
          file.name.slice(0, 240),
          file.type,
          file.size,
          path.join("storage", "kyc-docs", safeName),
        ]
      );

      await client.query(
        `
        UPDATE users
        SET kyc_status = 'PENDING', kyc_rejection_reason = NULL
        WHERE id = $1
        `,
        [user.id]
      );

      await client.query(
        `
        INSERT INTO outbox_events (event_type, payload)
        VALUES ('KYC_DOCUMENT_SUBMITTED', $1::jsonb)
        `,
        [
          JSON.stringify({
            userId: user.id,
            email: user.email,
            documentId: docRes.rows[0].id,
            docType,
            universityCode: user.university_code || "SU",
            faculty: user.faculty,
          }),
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ document: docRes.rows[0] }, { status: 201 });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при качване на документ.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
