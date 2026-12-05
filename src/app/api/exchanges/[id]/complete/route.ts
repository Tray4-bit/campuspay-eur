import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redis";
import { completeEscrowExchange } from "@/services/escrow.service";

const completeSchema = z.object({
  actorUserId: z.string().uuid(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rate = await checkRateLimit(`exchange-complete:${ip}`, 10, 60);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Твърде много заявки. Опитайте след малко." },
      { status: 429 }
    );
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const { actorUserId } = completeSchema.parse(body);

    const exchange = await completeEscrowExchange(id, actorUserId);
    return NextResponse.json({ exchange }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Грешка при приключване на обмена.";
    const status = message.startsWith("FORBIDDEN") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
