import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const res = await db.query(`
      SELECT id, code, name, allowed_domains, faculties
      FROM universities
      ORDER BY id ASC
    `);
    return NextResponse.json({ universities: res.rows });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при зареждане на университетите.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
