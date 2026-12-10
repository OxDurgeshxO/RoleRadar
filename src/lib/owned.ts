// Which analyses belong to this browser. The app has no accounts, so an httpOnly
// cookie holds the visitor's own analysis ids; history and delete are limited to them.
// ponytail: newest 24 per browser, lost with the cookie. Add real accounts if history must follow a user.

export const OWNED_COOKIE = "rr_ids";
const MAX_OWNED = 24;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseOwned(value: string | undefined): string[] {
  return (value ?? "").split(".").filter((v) => UUID.test(v)).slice(0, MAX_OWNED);
}

export function addOwned(value: string | undefined, id: string): string {
  return [id, ...parseOwned(value).filter((v) => v !== id)].slice(0, MAX_OWNED).join(".");
}
