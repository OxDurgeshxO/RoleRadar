/**
 * Logs a failure without its message. Database errors repeat the query's values, which
 * include the resume, so only the error's type, code and place in the code are logged.
 */
export function logFailure(where: string, err: unknown): void {
  const e = err instanceof Error ? err : undefined;
  const cause = e?.cause as { code?: unknown } | undefined;
  console.error(where, {
    error: e?.name ?? typeof err,
    code: (e as { code?: unknown } | undefined)?.code ?? cause?.code,
    // The stack starts with the message, so remove that first.
    at: e?.stack?.replace(e.message, "").split("\n").find((line) => /^\s+at .*:\d+:\d+\)?$/.test(line))?.trim(),
  });
}

/** Like logFailure, but silent when no database is configured, where falling back is normal. */
export function logDbFailure(where: string, err: unknown): void {
  if (process.env.DATABASE_URL) logFailure(where, err);
}
