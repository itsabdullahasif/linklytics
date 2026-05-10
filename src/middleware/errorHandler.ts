import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { HttpError } from "../services/linkService";
import { logger } from "../lib/logger";

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: err.message,
      code: err.code ?? "http_error",
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "Validation failed",
      code: "validation_error",
      issues: err.errors.map((e) => ({
        path: e.path.join("."),
        message: e.message,
      })),
    });
  }

  logger.error({ err }, "unhandled error");
  return res.status(500).json({
    error: "Internal server error",
    code: "internal_error",
  });
};
