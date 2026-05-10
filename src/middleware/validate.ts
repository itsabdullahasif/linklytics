import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { ZodSchema } from "zod";

type Source = "body" | "query" | "params";

export function validate(schema: ZodSchema, source: Source = "body"): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(result.error);
    }
    // Attach the parsed (and possibly defaulted) value back so downstream
    // handlers always read the validated shape.
    (req as Request & { validated?: Record<Source, unknown> }).validated = {
      ...(req as Request & { validated?: Record<Source, unknown> }).validated,
      [source]: result.data,
    } as Record<Source, unknown>;
    return next();
  };
}

export function getValidated<T>(req: Request, source: Source = "body"): T {
  const v = (req as Request & { validated?: Record<Source, unknown> }).validated;
  if (!v || !(source in v)) {
    throw new Error(`Validated ${source} not found on request`);
  }
  return v[source] as T;
}
