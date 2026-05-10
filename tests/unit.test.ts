import { describe, it, expect } from "vitest";
import { generateSlug, isValidCustomSlug, SLUG_REGEX } from "../src/lib/slug";
import { lookupCountry } from "../src/services/geoService";
import type { Request } from "express";
import {
  createLinkSchema,
  slugParamSchema,
  statsQuerySchema,
} from "../src/schemas/links";

describe("slug generator", () => {
  it("emits 8 URL-safe alphanumerics", () => {
    for (let i = 0; i < 50; i++) {
      const s = generateSlug();
      expect(s).toMatch(/^[A-Za-z0-9]{8}$/);
      expect(SLUG_REGEX.test(s)).toBe(true);
    }
  });

  it("does not collide trivially in 100 draws", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(generateSlug());
    // Birthday-paradox math says the chance of collision in 100 draws of an
    // 8-char ~54-symbol space is negligible. If this trips we have a bug.
    expect(seen.size).toBe(100);
  });
});

describe("custom slug validation", () => {
  it("accepts 3-30 char alphanumeric, dash, underscore", () => {
    expect(isValidCustomSlug("abc")).toBe(true);
    expect(isValidCustomSlug("my-link_1")).toBe(true);
    expect(isValidCustomSlug("A".repeat(30))).toBe(true);
  });

  it("rejects too short / too long / invalid chars", () => {
    expect(isValidCustomSlug("ab")).toBe(false);
    expect(isValidCustomSlug("a".repeat(31))).toBe(false);
    expect(isValidCustomSlug("has space")).toBe(false);
    expect(isValidCustomSlug("with/slash")).toBe(false);
    expect(isValidCustomSlug("emoji😀")).toBe(false);
  });
});

describe("geo lookup", () => {
  function makeReq(headers: Record<string, string | string[]>): Request {
    return { headers } as unknown as Request;
  }

  it("returns Cloudflare country header uppercased", () => {
    expect(lookupCountry(makeReq({ "cf-ipcountry": "us" }))).toBe("US");
  });

  it("falls back to Vercel header", () => {
    expect(lookupCountry(makeReq({ "x-vercel-ip-country": "DE" }))).toBe("DE");
  });

  it("returns Unknown when no headers are present", () => {
    expect(lookupCountry(makeReq({}))).toBe("Unknown");
  });

  it("handles array-valued headers", () => {
    expect(lookupCountry(makeReq({ "cf-ipcountry": ["IN", "FR"] }))).toBe("IN");
  });
});

describe("zod schemas", () => {
  it("createLinkSchema accepts a valid url-only payload", () => {
    const r = createLinkSchema.safeParse({ url: "https://example.com" });
    expect(r.success).toBe(true);
  });

  it("createLinkSchema rejects a non-url", () => {
    const r = createLinkSchema.safeParse({ url: "not a url" });
    expect(r.success).toBe(false);
  });

  it("createLinkSchema rejects bad custom slug", () => {
    const r = createLinkSchema.safeParse({
      url: "https://example.com",
      customSlug: "no",
    });
    expect(r.success).toBe(false);
  });

  it("createLinkSchema accepts ISO datetime expiresAt", () => {
    const r = createLinkSchema.safeParse({
      url: "https://example.com",
      expiresAt: "2099-01-01T00:00:00Z",
    });
    expect(r.success).toBe(true);
  });

  it("statsQuerySchema defaults to day", () => {
    const r = statsQuerySchema.safeParse({});
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.groupBy).toBe("day");
  });

  it("statsQuerySchema rejects unknown groupBy", () => {
    const r = statsQuerySchema.safeParse({ groupBy: "decade" });
    expect(r.success).toBe(false);
  });

  it("slugParamSchema enforces length bounds", () => {
    expect(slugParamSchema.safeParse({ slug: "" }).success).toBe(false);
    expect(slugParamSchema.safeParse({ slug: "a".repeat(61) }).success).toBe(false);
    expect(slugParamSchema.safeParse({ slug: "ok" }).success).toBe(true);
  });
});
