import bcrypt from "bcrypt";
import type { Link } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { redis, REDIS_KEYS, SLUG_CACHE_TTL_SECONDS } from "../lib/redis";
import { generateSlug, isValidCustomSlug } from "../lib/slug";
import { logger } from "../lib/logger";

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS ?? 10);
const MAX_SLUG_RETRIES = 5;

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export interface CreateLinkArgs {
  url: string;
  customSlug?: string;
  expiresAt?: string;
  password?: string;
}

export interface CachedLink {
  id: string;
  slug: string;
  url: string;
  expiresAt: string | null;
  passwordProtected: boolean;
  passwordHash: string | null;
}

function toCacheable(link: Link): CachedLink {
  return {
    id: link.id,
    slug: link.slug,
    url: link.url,
    expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
    passwordProtected: Boolean(link.passwordHash),
    passwordHash: link.passwordHash,
  };
}

export async function createLink(args: CreateLinkArgs): Promise<Link> {
  const { url, customSlug, expiresAt, password } = args;

  let passwordHash: string | null = null;
  if (password) {
    passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  const expires = expiresAt ? new Date(expiresAt) : null;
  if (expires && Number.isNaN(expires.getTime())) {
    throw new HttpError(400, "Invalid expiresAt", "invalid_expires_at");
  }

  if (customSlug) {
    if (!isValidCustomSlug(customSlug)) {
      throw new HttpError(400, "Invalid custom slug", "invalid_slug");
    }
    const existing = await prisma.link.findUnique({ where: { slug: customSlug } });
    if (existing) {
      throw new HttpError(409, "Slug already in use", "slug_taken");
    }
    return prisma.link.create({
      data: {
        slug: customSlug,
        url,
        passwordHash,
        expiresAt: expires,
      },
    });
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < MAX_SLUG_RETRIES; attempt++) {
    const slug = generateSlug();
    try {
      return await prisma.link.create({
        data: {
          slug,
          url,
          passwordHash,
          expiresAt: expires,
        },
      });
    } catch (err: unknown) {
      lastError = err;
      // Prisma P2002 is a unique constraint violation — slug collision: retry.
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2002"
      ) {
        logger.warn({ slug, attempt }, "slug collision, retrying");
        continue;
      }
      throw err;
    }
  }
  logger.error({ err: lastError }, "exhausted slug retries");
  throw new HttpError(500, "Could not generate unique slug", "slug_exhausted");
}

export async function getLinkBySlugCached(slug: string): Promise<CachedLink | null> {
  const cacheKey = REDIS_KEYS.slugCache(slug);
  try {
    const hit = await redis.get(cacheKey);
    if (hit) {
      return JSON.parse(hit) as CachedLink;
    }
  } catch (err) {
    logger.warn({ err }, "redis cache read failed");
  }

  const link = await prisma.link.findUnique({ where: { slug } });
  if (!link) return null;
  const cacheable = toCacheable(link);
  try {
    await redis.set(cacheKey, JSON.stringify(cacheable), "EX", SLUG_CACHE_TTL_SECONDS);
  } catch (err) {
    logger.warn({ err }, "redis cache write failed");
  }
  return cacheable;
}

export async function invalidateSlugCache(slug: string): Promise<void> {
  try {
    await redis.del(REDIS_KEYS.slugCache(slug));
  } catch (err) {
    logger.warn({ err }, "redis cache delete failed");
  }
}

export async function getLinkById(id: string): Promise<Link | null> {
  return prisma.link.findUnique({ where: { id } });
}

export async function deleteLinkById(id: string): Promise<Link | null> {
  const existing = await prisma.link.findUnique({ where: { id } });
  if (!existing) return null;
  await prisma.link.delete({ where: { id } });
  await invalidateSlugCache(existing.slug);
  return existing;
}

export function buildShortUrl(slug: string): string {
  const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/${slug}`;
}

export async function verifyLinkPassword(hash: string, attempt: string): Promise<boolean> {
  return bcrypt.compare(attempt, hash);
}
