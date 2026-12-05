import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const res = await db.query(`
      SELECT id, full_name, email, faculty, kyc_status, role
      FROM users
      ORDER BY created_at ASC
    `);
    return NextResponse.json({ users: res.rows });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при зареждане на потребителите.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
