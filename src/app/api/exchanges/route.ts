import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redis";
import { createEscrowExchange } from "@/services/escrow.service";

const createExchangeSchema = z.object({
  buyerId: z.string().uuid(),
  skillId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  co2SavedKg: z.number().min(0).max(1000).optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rate = await checkRateLimit(`exchange:${ip}`, 10, 60);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Твърде много заявки. Опитайте след малко." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = createExchangeSchema.parse(body);
    const data = await createEscrowExchange(parsed);
    return NextResponse.json(data, { status: data.idempotentReplay ? 200 : 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при създаване на обмен.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
