import { customAlphabet } from "nanoid";

// URL-safe alphabet: alphanumerics only (no ambiguous chars like 0/O/1/l).
const ALPHABET =
  "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";

const SLUG_LENGTH = 8;

export const SLUG_REGEX = /^[A-Za-z0-9_-]{3,30}$/;

const generator = customAlphabet(ALPHABET, SLUG_LENGTH);

export function generateSlug(): string {
  return generator();
}

export function isValidCustomSlug(slug: string): boolean {
  return SLUG_REGEX.test(slug);
}
