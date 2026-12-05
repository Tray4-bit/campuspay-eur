import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { db } from "@/lib/db";

const registerSchema = z.object({
  fullName: z.string().min(2, "Името трябва да е поне 2 символа.").max(100),
  email: z.string().email("Въведете валиден имейл.").max(120),
  universityCode: z.string().min(2, "Изберете университет.").max(32),
  faculty: z.string().min(2, "Изберете факултет.").max(120),
  customFaculty: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { fullName, email, universityCode, faculty, customFaculty } =
      registerSchema.parse(body);

    const normalizedEmail = email.trim().toLowerCase();
    const domain = normalizedEmail.split("@")[1] || "";
    const normalizedUni = universityCode.trim().toUpperCase();

    const uniRes = await db.query(
      `SELECT code, name, allowed_domains, faculties FROM universities WHERE code = $1`,
      [normalizedUni]
    );

    if (uniRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Избраният университет не е намерен." },
        { status: 400 }
      );
    }

    const uni = uniRes.rows[0] as {
      code: string;
      name: string;
      allowed_domains: string[];
      faculties: string[];
    };

    const domainAllowed =
      Array.isArray(uni.allowed_domains) &&
      uni.allowed_domains.some((d) => domain === d.toLowerCase());

    if (!domainAllowed) {
      return NextResponse.json(
        {
          error: `Имейлът трябва да е с домейн на ${uni.name} (${uni.allowed_domains
            .map((d) => "@" + d)
            .join(", ")}).`,
        },
        { status: 400 }
      );
    }

    const isCustom = faculty.trim() === "__CUSTOM__";
    const resolvedFaculty = isCustom
      ? (customFaculty || "").trim()
      : faculty.trim();

    if (!resolvedFaculty || resolvedFaculty.length < 2) {
      return NextResponse.json(
        { error: "Въведете наименование на звено или специалност (поне 2 символа)." },
        { status: 400 }
      );
    }

    if (!isCustom) {
      const facultyAllowed =
        Array.isArray(uni.faculties) && uni.faculties.includes(resolvedFaculty);
      if (!facultyAllowed) {
        return NextResponse.json(
          { error: "Избраният факултет не съответства на избрания университет." },
          { status: 400 }
        );
      }
    }

    const passwordHash = crypto
      .createHash("sha256")
      .update(crypto.randomBytes(32).toString("hex"))
      .digest("hex");

    const client = await db.connect();
    try {
      await client.query("BEGIN");

      const userRes = await client.query(
        `
        INSERT INTO users (
          full_name, email, password_hash, university_code, faculty,
          role, kyc_status, trust_score
        )
        VALUES ($1, $2, $3, $4, $5, 'STUDENT', 'PENDING', 5.00)
        RETURNING id, full_name, email, university_code, faculty, kyc_status, role
        `,
        [
          fullName.trim(),
          normalizedEmail,
          passwordHash,
          uni.code,
          resolvedFaculty,
        ]
      );

      const createdUser = userRes.rows[0];

      await client.query(
        `
        INSERT INTO wallets (user_id, currency, earned_eur, purchased_eur, locked_eur)
        VALUES ($1, 'EUR', 0.00, 0.00, 0.00)
        `,
        [createdUser.id]
      );

      await client.query(
        `
        INSERT INTO outbox_events (event_type, payload)
        VALUES ('USER_REGISTERED_PENDING_KYC', $1::jsonb)
        `,
        [
          JSON.stringify({
            userId: createdUser.id,
            email: createdUser.email,
            universityCode: uni.code,
            faculty: createdUser.faculty,
            kycStatus: "PENDING",
          }),
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ user: createdUser }, { status: 201 });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    const pgErr = err as {
      code?: string;
      message?: string;
      issues?: Array<{ message: string }>;
    };
    if (pgErr.code === "23505") {
      return NextResponse.json(
        {
          error:
            "Вече съществува акаунт с този имейл. Изберете го от списъка с профили.",
        },
        { status: 409 }
      );
    }
    const message =
      pgErr.issues?.[0]?.message ||
      pgErr.message ||
      "Грешка при създаване на акаунт.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
