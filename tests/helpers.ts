import { afterAll, beforeAll, beforeEach } from "vitest";
import { prisma } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";
import { createApp } from "../src/app";

export const app = createApp();

beforeAll(async () => {
  // Verify DB connection up front so tests fail fast with a clear error if
  // docker-compose hasn't been started.
  await prisma.$queryRaw`SELECT 1`;
  await redis.ping();
});

beforeEach(async () => {
  await prisma.click.deleteMany({});
  await prisma.link.deleteMany({});
  await redis.flushdb();
});

afterAll(async () => {
  await prisma.$disconnect();
  redis.disconnect();
});
