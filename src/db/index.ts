import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL || "";

if (!databaseUrl && process.env.NODE_ENV === "production") {
  console.warn("DATABASE_URL is not set. In-memory fallback will handle analysis requests.");
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

const isLocalhost =
  databaseUrl.includes("127.0.0.1") ||
  databaseUrl.includes("localhost");

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    // Verify the server certificate. DATABASE_SSL_NO_VERIFY=true restores the old behaviour.
    ssl: isLocalhost ? false : process.env.DATABASE_SSL_NO_VERIFY === "true" ? { rejectUnauthorized: false } : true,
    connectionTimeoutMillis: 5000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
