import { createApp } from "./app";
import { startClickBatcher, stopClickBatcher } from "./workers/clickBatcher";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { redis } from "./lib/redis";

const PORT = Number(process.env.PORT ?? 3000);

const app = createApp();
const server = app.listen(PORT, () => {
  logger.info({ port: PORT }, "linklytics listening");
  startClickBatcher();
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "shutting down");
  stopClickBatcher();
  server.close();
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
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
