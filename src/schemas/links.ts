import { z } from "zod";
import { SLUG_REGEX } from "../lib/slug";

export const createLinkSchema = z.object({
  url: z
    .string()
    .url("url must be a valid URL")
    .max(2048, "url is too long"),
  customSlug: z
    .string()
    .regex(SLUG_REGEX, "customSlug must be 3-30 chars: letters, digits, _ or -")
    .optional(),
  expiresAt: z
    .string()
    .datetime({ message: "expiresAt must be an ISO 8601 datetime" })
    .optional(),
  password: z
    .string()
    .min(1, "password cannot be empty")
    .max(200, "password is too long")
    .optional(),
});

export type CreateLinkInput = z.infer<typeof createLinkSchema>;

export const statsQuerySchema = z.object({
  groupBy: z.enum(["day", "country", "referrer"]).default("day"),
});

export type StatsQuery = z.infer<typeof statsQuerySchema>;

export const slugParamSchema = z.object({
  slug: z.string().min(1).max(60),
});

export const idParamSchema = z.object({
  id: z.string().min(1).max(60),
});
