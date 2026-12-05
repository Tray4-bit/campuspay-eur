import { NextResponse } from "next/server";
import { Pool } from "pg";
import { redis } from "@/lib/redis";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"]!,
});

export async function GET() {
  const startedAt = Date.now();
  try {
    const [dbRes, redisPong] = await Promise.all([
      pool.query("SELECT NOW() AS db_time"),
      redis.ping(),
    ]);

    return NextResponse.json({
      status: "ok",
      currency: "EUR",
      postgres: {
        connected: true,
        serverTime: dbRes.rows[0].db_time,
      },
      redis: {
        connected: redisPong === "PONG",
      },
      latencyMs: Date.now() - startedAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Health check failed";
    return NextResponse.json(
      { status: "error", error: message },
      { status: 503 }
    );
  }
}
