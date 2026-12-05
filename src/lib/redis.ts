import Redis from "ioredis";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

const globalForRedis = globalThis as unknown as {
  redis?: Redis;
};

export const redis =
  globalForRedis.redis ??
  new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
  });

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

/**
 * 1. Distributed Lock за защита на портфейла (напр. lock:wallet:<userId>)
 * Връща true ако заключването е успешно, false ако портфейлът вече е заключен.
 */
export async function acquireWalletLock(
  userId: string,
  ttlSeconds = 5
): Promise<boolean> {
  const key = `lock:wallet:${userId}`;
  const result = await redis.set(key, "1", "EX", ttlSeconds, "NX");
  return result === "OK";
}

export async function releaseWalletLock(userId: string): Promise<void> {
  const key = `lock:wallet:${userId}`;
  await redis.del(key);
}

/**
 * 2. Rate Limiting (фиксиран прозорец в секунди)
 */
export async function checkRateLimit(
  identifier: string,
  maxRequests = 5,
  windowSeconds = 60
): Promise<{ allowed: boolean; remaining: number }> {
  const key = `ratelimit:${identifier}`;
  const currentCount = await redis.incr(key);

  if (currentCount === 1) {
    await redis.expire(key, windowSeconds);
  }

  const remaining = Math.max(0, maxRequests - currentCount);
  return {
    allowed: currentCount <= maxRequests,
    remaining,
  };
}

/**
 * 3. Кеширане с TTL (по подразбиране 60 секунди за /marketplace)
 */
export async function getOrSetCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds = 60
): Promise<T> {
  const cached = await redis.get(key);
  if (cached) {
    return JSON.parse(cached) as T;
  }

  const freshData = await fetcher();
  await redis.set(key, JSON.stringify(freshData), "EX", ttlSeconds);
  return freshData;
}

export async function invalidateCache(key: string): Promise<void> {
  await redis.del(key);
}
