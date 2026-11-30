/**
 * Postgres errors do not arrive bare. drizzle 0.45 throws a `DrizzleQueryError` whose `cause` is the
 * `pg` error, so reading `code`/`constraint` off the caught value never matches and every
 * duplicate-key path turns into an unhandled server error. Walk the cause chain instead.
 */
export type PgError = { code?: string; constraint?: string };

const MAX_CAUSE_DEPTH = 5;

export function pgError(error: unknown): PgError {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (current === null || typeof current !== "object") break;
    const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof candidate.code === "string") {
      return {
        code: candidate.code,
        constraint: typeof candidate.constraint === "string" ? candidate.constraint : undefined,
      };
    }
    current = candidate.cause;
  }
  return {};
}
