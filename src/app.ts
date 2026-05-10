import express, { Request, Response } from "express";
import swaggerUi from "swagger-ui-express";

import linksRouter from "./routes/links";
import redirectRouter from "./routes/redirect";
import statsRouter from "./routes/stats";
import { errorHandler } from "./middleware/errorHandler";
import { openApiSpec } from "./openapi";
import { prisma } from "./lib/prisma";
import { redis } from "./lib/redis";
import { logger } from "./lib/logger";

export function createApp(): express.Express {
  const app = express();

  app.set("trust proxy", true);
  app.use(express.json({ limit: "16kb" }));

  app.get("/healthz", async (_req: Request, res: Response) => {
    let dbOk = "ok";
    let redisOk = "ok";
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch (err) {
      logger.warn({ err }, "db ping failed");
      dbOk = "fail";
    }
    try {
      const pong = await redis.ping();
      if (pong !== "PONG") redisOk = "fail";
    } catch (err) {
      logger.warn({ err }, "redis ping failed");
      redisOk = "fail";
    }
    const status = dbOk === "ok" && redisOk === "ok" ? "ok" : "degraded";
    res.status(status === "ok" ? 200 : 503).json({ status, db: dbOk, redis: redisOk });
  });

  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get("/openapi.json", (_req, res) => res.json(openApiSpec));

  app.use("/links", linksRouter);
  app.use("/links", statsRouter);

  // Slug redirect comes last because it's a catch-all under "/".
  app.use("/", redirectRouter);

  app.use(errorHandler);

  return app;
}
