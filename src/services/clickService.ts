import { prisma } from "../lib/prisma";
import { redis, REDIS_KEYS } from "../lib/redis";
import { logger } from "../lib/logger";

export interface ClickEvent {
  linkId: string;
  occurredAt: string; // ISO
  country: string;
  referrer: string | null;
  userAgent: string | null;
}

/**
 * Fire-and-forget enqueue. Pushes a click event onto a Redis list and increments
 * a per-link counter. Never throws — analytics shouldn't fail the redirect.
 */
export async function enqueueClick(event: ClickEvent): Promise<void> {
  try {
    await Promise.all([
      redis.rpush(REDIS_KEYS.clickQueue, JSON.stringify(event)),
      redis.incr(REDIS_KEYS.clickCounter(event.linkId)),
    ]);
  } catch (err) {
    logger.warn({ err }, "failed to enqueue click");
  }
}

/**
 * Drain up to `batchSize` events from the click queue and persist them.
 * Returns number of events written. Errors are logged, not thrown.
 */
export async function drainClickQueue(batchSize = 200): Promise<number> {
  let written = 0;
  try {
    const raw = await redis.lpop(REDIS_KEYS.clickQueue, batchSize);
    if (!raw || (Array.isArray(raw) && raw.length === 0)) return 0;
    const items = Array.isArray(raw) ? raw : [raw];

    const events: ClickEvent[] = [];
    for (const entry of items) {
      try {
        events.push(JSON.parse(entry) as ClickEvent);
      } catch {
        logger.warn({ entry }, "failed to parse click event");
      }
    }
    if (events.length === 0) return 0;

    const data = events.map((e) => ({
      linkId: e.linkId,
      occurredAt: new Date(e.occurredAt),
      country: e.country,
      referrer: e.referrer,
      userAgent: e.userAgent,
    }));

    const result = await prisma.click.createMany({
      data,
      skipDuplicates: true,
    });
    written = result.count;
  } catch (err) {
    logger.error({ err }, "drainClickQueue failed");
  }
  return written;
}

export interface StatsResult {
  totalClicks: number;
  groupBy: "day" | "country" | "referrer";
  windowDays: number;
  breakdown: { key: string; count: number }[];
}

export async function getStats(
  linkId: string,
  groupBy: "day" | "country" | "referrer",
  windowDays = 90,
): Promise<StatsResult> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  const total = await prisma.click.count({
    where: { linkId, occurredAt: { gte: since } },
  });

  let breakdown: { key: string; count: number }[] = [];

  if (groupBy === "country") {
    const rows = await prisma.click.groupBy({
      by: ["country"],
      where: { linkId, occurredAt: { gte: since } },
      _count: { _all: true },
      orderBy: { _count: { country: "desc" } },
    });
    breakdown = rows.map((r) => ({
      key: r.country,
      count: r._count._all,
    }));
  } else if (groupBy === "referrer") {
    const rows = await prisma.click.groupBy({
      by: ["referrer"],
      where: { linkId, occurredAt: { gte: since } },
      _count: { _all: true },
      orderBy: { _count: { referrer: "desc" } },
    });
    breakdown = rows.map((r) => ({
      key: r.referrer ?? "(direct)",
      count: r._count._all,
    }));
  } else {
    // groupBy day — use raw query for date_trunc since Prisma groupBy
    // doesn't support truncation directly across all DBs.
    const rows = await prisma.$queryRaw<{ day: Date; count: bigint }[]>`
      SELECT date_trunc('day', "occurredAt") AS day, COUNT(*)::bigint AS count
      FROM "Click"
      WHERE "linkId" = ${linkId} AND "occurredAt" >= ${since}
      GROUP BY day
      ORDER BY day DESC
    `;
    breakdown = rows.map((r) => ({
      key: r.day.toISOString().slice(0, 10),
      count: Number(r.count),
    }));
  }

  return {
    totalClicks: total,
    groupBy,
    windowDays,
    breakdown,
  };
}
