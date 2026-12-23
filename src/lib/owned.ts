// Which analyses belong to this browser. The app has no accounts, so an httpOnly
// cookie holds the visitor's own analysis ids; history and delete are limited to them.
// The list is signed: knowing a report link must not be enough to claim or delete it.
// ponytail: newest 24 per browser, lost with the cookie. Add real accounts if history must follow a user.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const OWNED_COOKIE = "rr_ids";
const MAX_OWNED = 24;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Prefer a dedicated COOKIE_SECRET; DATABASE_URL is the fallback. Changing the key empties visitors' history. Without a database the store is
// per process, and so is the random key.
const KEY = process.env.COOKIE_SECRET || process.env.DATABASE_URL || randomBytes(32).toString("hex");

if (process.env.NODE_ENV === "production" && !process.env.COOKIE_SECRET && !process.env.DATABASE_URL) {
  console.error("COOKIE_SECRET is not set: visitors will lose their history and cannot delete reports.");
}

const sign = (ids: string) => createHmac("sha256", KEY).update(`${OWNED_COOKIE}:${ids}`).digest("base64url");

/** Cookie format: `id.id.id:signature`. Anything not signed by us owns nothing. */
export function parseOwned(value: string | undefined): string[] {
  const [ids = "", signature = ""] = (value ?? "").split(":");
  const expected = Buffer.from(sign(ids));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return [];
  return ids.split(".").filter((v) => UUID.test(v)).slice(0, MAX_OWNED);
}

export function addOwned(value: string | undefined, id: string): string {
  const ids = [id, ...parseOwned(value).filter((v) => v !== id)].slice(0, MAX_OWNED).join(".");
  return `${ids}:${sign(ids)}`;
}
