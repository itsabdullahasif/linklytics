import type { RequestHandler } from "express";
import bcrypt from "bcrypt";
import { HttpError } from "../services/linkService";

/**
 * Optional API-key check. If `API_KEY_HASH` is set in the environment, the
 * incoming `X-API-Key` header must compare-equal under bcrypt. If the env var
 * is empty/unset, the middleware is a no-op (anonymous access allowed).
 */
export const requireApiKey: RequestHandler = async (req, _res, next) => {
  const expectedHash = process.env.API_KEY_HASH;
  if (!expectedHash || expectedHash.trim() === "") {
    return next();
  }
  const provided = req.header("x-api-key");
  if (!provided) {
    return next(new HttpError(401, "Missing X-API-Key header", "missing_api_key"));
  }
  try {
    const ok = await bcrypt.compare(provided, expectedHash);
    if (!ok) {
      return next(new HttpError(401, "Invalid API key", "invalid_api_key"));
    }
  } catch {
    return next(new HttpError(401, "Invalid API key", "invalid_api_key"));
  }
  return next();
};
