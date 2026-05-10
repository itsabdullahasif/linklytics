import { afterAll, beforeAll, beforeEach } from "vitest";
import { prisma } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";
import { createApp } from "../src/app";

export const app = createApp();

/**
 * Mutable holder for infra readiness so individual tests can read the
 * current value at run time (after `beforeAll` populates it). A bare
 * `let` export would not be visible to importers as a live binding when
 * read inside test bodies in some bundler configurations.
 */
export const infraReadyState: { ready: boolean } = { ready: false };

beforeAll(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await redis.ping();
    infraReadyState.ready = true;
  } catch {
    infraReadyState.ready = false;
  }
});

beforeEach(async () => {
  if (!infraReadyState.ready) return;
  await prisma.click.deleteMany({});
  await prisma.link.deleteMany({});
  await redis.flushdb();
});

afterAll(async () => {
  try {
    await prisma.$disconnect();
  } catch {
    // ignore
  }
  try {
    redis.disconnect();
  } catch {
    // ignore
  }
});
