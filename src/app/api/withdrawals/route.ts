import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redis";
import { createWithdrawalRequest } from "@/services/withdrawal.service";

const createWithdrawalSchema = z.object({
  userId: z.string().uuid(),
  amountEur: z.number().positive().max(50000),
  idempotencyKey: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rate = await checkRateLimit(`withdrawal:${ip}`, 5, 60);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Превишен лимит за заявки за теглене (макс. 5 в минута)." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = createWithdrawalSchema.parse(body);
    const data = await createWithdrawalRequest(parsed);
    return NextResponse.json(data, { status: data.idempotentReplay ? 200 : 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при заявка за теглене.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
