import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6380";

export const redis = new Redis(REDIS_URL, {
  lazyConnect: false,
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
});

redis.on("error", (err) => {
  // eslint-disable-next-line no-console
  console.error("[redis] error", err.message);
});

export const REDIS_KEYS = {
  slugCache: (slug: string) => `slug:${slug}`,
  rateLimitCreate: (ip: string) => `ratelimit:create:${ip}`,
  clickQueue: "clicks:queue",
  clickCounter: (linkId: string) => `clicks:count:${linkId}`,
} as const;

export const SLUG_CACHE_TTL_SECONDS = 60 * 60; // 1 hour
