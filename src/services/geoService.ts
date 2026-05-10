import type { Request } from "express";

/**
 * Header-based country lookup.
 *
 * Reads `cf-ipcountry` (Cloudflare) or `x-vercel-ip-country` (Vercel) when present.
 * Returns "Unknown" otherwise. Intentionally avoids any third-party geo-IP service
 * or paid API. To enable real geo lookups, wire in a local GeoLite2 database.
 */
export function lookupCountry(req: Request): string {
  const candidates = ["cf-ipcountry", "x-vercel-ip-country", "x-country-code"];
  for (const header of candidates) {
    const raw = req.headers[header];
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim().toUpperCase();
    }
    if (Array.isArray(raw) && raw[0]) {
      return raw[0].trim().toUpperCase();
    }
  }
  return "Unknown";
}
