/**
 * Deterministic thousands grouping for landing counters.
 * Mirrors the grouping in lib/format so server and client markup match
 * without a locale lookup.
 */
export function group(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
