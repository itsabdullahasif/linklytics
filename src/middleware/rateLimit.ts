import type { RequestHandler } from "express";
import { redis, REDIS_KEYS } from "../lib/redis";
import { logger } from "../lib/logger";
import { HttpError } from "../services/linkService";

export interface SlidingWindowOptions {
  windowSeconds: number;
  maxRequests: number;
}

/**
 * Sliding-window rate limiter backed by a Redis sorted set.
 *
 * Each request adds the current timestamp; old entries outside the window are
 * evicted; remaining count is checked against `maxRequests`. If Redis is
 * unavailable the limiter fails open (logs a warning and lets the request
 * through) — analytics shouldn't take the redirect path down.
 */
export function rateLimitCreate(opts: SlidingWindowOptions): RequestHandler {
  const { windowSeconds, maxRequests } = opts;

  return async (req, _res, next) => {
    const ip =
      (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
      req.ip ||
      "unknown";
    const key = REDIS_KEYS.rateLimitCreate(ip);
    const now = Date.now();
    const windowStart = now - windowSeconds * 1000;

    try {
      const pipeline = redis.multi();
      pipeline.zremrangebyscore(key, 0, windowStart);
      pipeline.zadd(key, now, `${now}-${Math.random()}`);
      pipeline.zcard(key);
      pipeline.expire(key, windowSeconds);
      const result = await pipeline.exec();
      if (!result) {
        return next();
      }
      const cardEntry = result[2];
      const count = (cardEntry?.[1] as number | null) ?? 0;
      if (count > maxRequests) {
        return next(
          new HttpError(
            429,
            `Rate limit exceeded: ${maxRequests} requests per ${windowSeconds}s`,
            "rate_limited",
          ),
        );
      }
    } catch (err) {
      logger.warn({ err }, "rate limiter fail-open");
    }
    return next();
  };
}
