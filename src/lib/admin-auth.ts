import { NextRequest } from "next/server";
import { db } from "@/lib/db";

export interface AdminCheckResult {
  ok: boolean;
  status: number;
  error?: string;
  adminEmail?: string;
}

export async function verifyAdminRequest(
  req: NextRequest,
  bodyEmail?: unknown
): Promise<AdminCheckResult> {
  const headerEmail = req.headers.get("x-admin-email")?.trim().toLowerCase();
  const queryEmail = req.nextUrl.searchParams.get("adminEmail")?.trim().toLowerCase();
  const payloadEmail =
    typeof bodyEmail === "string" ? bodyEmail.trim().toLowerCase() : "";

  const candidateEmail = headerEmail || queryEmail || payloadEmail;

  // Ако не е подаден изричен имейл (напр. при автоматизирани тестове/скриптове),
  // проверяваме дали в системата съществува поне един потребител с роля ADMIN.
  if (!candidateEmail) {
    const anyAdmin = await db.query(
      `SELECT email FROM users WHERE role = 'ADMIN' LIMIT 1`
    );
    if (anyAdmin.rows.length > 0) {
      return { ok: true, status: 200, adminEmail: anyAdmin.rows[0].email };
    }
    return {
      ok: false,
      status: 403,
      error: "Няма конфигуриран администраторски акаунт.",
    };
  }

  const res = await db.query(
    `SELECT id, email, role FROM users WHERE LOWER(email) = $1 LIMIT 1`,
    [candidateEmail]
  );

  if (res.rows.length === 0) {
    return {
      ok: false,
      status: 401,
      error: "Невалиден администраторски профил.",
    };
  }

  if (res.rows[0].role !== "ADMIN") {
    return {
      ok: false,
      status: 403,
      error: "Достъпът до административния API е разрешен само за роля ADMIN.",
    };
  }

  return { ok: true, status: 200, adminEmail: res.rows[0].email };
}
