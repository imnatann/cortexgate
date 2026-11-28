/**
 * In-flight requests per provider. Scope limit: this counts inside one process only, so it bounds a
 * single instance, not the fleet — N replicas each admit up to `limit`.
 */
const counts = new Map<string, number>();

/** Reserves a slot, or returns `null` when the provider is already at its limit. */
export function acquire(providerId: string, limit: number): (() => void) | null {
  const cap = limit >= 1 ? Math.floor(limit) : 1;
  const current = counts.get(providerId) ?? 0;
  if (current >= cap) return null;
  counts.set(providerId, current + 1);

  let released = false;
  return () => {
    // Idempotent: a double release would free a slot another request is using.
    if (released) return;
    released = true;
    const next = (counts.get(providerId) ?? 1) - 1;
    if (next <= 0) counts.delete(providerId);
    else counts.set(providerId, next);
  };
}

export function inFlight(providerId: string): number {
  return counts.get(providerId) ?? 0;
}

/** Test seam: forget every reservation. */
export function resetLimiter(): void {
  counts.clear();
}
