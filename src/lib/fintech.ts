import { acquireWalletLock, releaseWalletLock } from "@/lib/redis";

export function roundEur(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateWithdrawalBreakdown(amountEur: number) {
  const gross = roundEur(amountEur);
  const fee = roundEur(gross * 0.05);
  const payout = roundEur(gross - fee);
  return {
    amountEur: gross,
    feeAmount: fee,
    payoutAmount: payout,
  };
}

export async function withWalletLock<T>(
  userId: string,
  fn: () => Promise<T>,
  ttlSeconds = 5
): Promise<T> {
  const acquired = await acquireWalletLock(userId, ttlSeconds);
  if (!acquired) {
    throw new Error(
      "WALLET_LOCKED: Портфейлът в момента обработва друга операция. Опитайте след секунда."
    );
  }

  try {
    return await fn();
  } finally {
    await releaseWalletLock(userId);
  }
}
