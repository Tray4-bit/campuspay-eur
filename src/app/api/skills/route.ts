import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { z } from "zod";
import * as redisLib from "@/lib/redis";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"]!,
});

const createSkillSchema = z.object({
  userId: z.string().uuid(),
  title: z.string().min(4).max(120),
  description: z.string().min(10).max(1000),
  priceEur: z.number().positive().max(10000),
  category: z.string().min(2).max(50),
});

async function clearSkillsCache() {
  const anyLib = redisLib as Record<string, unknown>;
  if (typeof anyLib.deleteCache === "function") {
    await (anyLib.deleteCache as (k: string) => Promise<void>)("marketplace:skills:active");
    return;
  }
  if (typeof anyLib.delCache === "function") {
    await (anyLib.delCache as (k: string) => Promise<void>)("marketplace:skills:active");
    return;
  }
  if (typeof anyLib.invalidateCache === "function") {
    await (anyLib.invalidateCache as (k: string) => Promise<void>)("marketplace:skills:active");
    return;
  }
}

export async function GET() {
  try {
    const skills = await redisLib.getOrSetCache(
      "marketplace:skills:active",
      async () => {
        const res = await pool.query(`
          SELECT
            s.id,
            s.user_id,
            s.title,
            s.description,
            s.price_eur,
            s.category,
            s.status,
            u.full_name AS seller_name,
            u.faculty AS seller_faculty,
            u.trust_score AS seller_trust_score
          FROM skills s
          JOIN users u ON u.id = s.user_id
          WHERE s.status = 'ACTIVE'
          ORDER BY s.created_at DESC
        `);
        return res.rows;
      },
      10
    );

    return NextResponse.json({ skills });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при зареждане на услугите.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createSkillSchema.parse(body);

    const userRes = await pool.query(
      `SELECT id, kyc_status FROM users WHERE id = $1`,
      [parsed.userId]
    );
    if (userRes.rows.length === 0) {
      return NextResponse.json({ error: "Потребителят не е намерен." }, { status: 404 });
    }
    if (userRes.rows[0].kyc_status !== "VERIFIED") {
      return NextResponse.json(
        { error: "KYC_REQUIRED: Само верифицирани студенти могат да публикуват услуги." },
        { status: 403 }
      );
    }

    const insRes = await pool.query(
      `
      INSERT INTO skills (user_id, title, description, price_eur, category, status)
      VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
      RETURNING *
      `,
      [
        parsed.userId,
        parsed.title,
        parsed.description,
        parsed.priceEur,
        parsed.category,
      ]
    );

    await clearSkillsCache();

    return NextResponse.json({ skill: insRes.rows[0] }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при публикуване на услуга.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
