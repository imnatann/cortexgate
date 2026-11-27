/**
 * Deterministic formatters. No Intl, no locale lookup: the same input produces
 * the same string on every runtime so server and client markup match.
 */

function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function trim(value: string): string {
  return value.includes(".") ? value.replace(/\.?0+$/, "") : value;
}

/** `usd(48.72)` gives `$48.72`. Negative values render as `-$4.18`. */
export function usd(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "$0.00";
  const safeDigits = Math.max(0, Math.min(6, Math.trunc(digits)));
  const negative = n < 0;
  const fixed = Math.abs(n).toFixed(safeDigits);
  const [whole, fraction] = fixed.split(".");
  const body = fraction ? `${group(whole)}.${fraction}` : group(whole);
  return `${negative ? "-" : ""}$${body}`;
}

/** `compactTokens(18400000)` gives `18.4M`. */
export function compactTokens(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}${trim((abs / 1e9).toFixed(2))}B`;
  if (abs >= 1e6) return `${sign}${trim((abs / 1e6).toFixed(2))}M`;
  if (abs >= 1e3) return `${sign}${trim((abs / 1e3).toFixed(2))}k`;
  return `${sign}${Math.round(abs)}`;
}

/** `ms(3.6)` gives `3.6ms`, `ms(114.25)` gives `114ms`. */
export function ms(n: number): string {
  if (!Number.isFinite(n)) return "0ms";
  const abs = Math.abs(n);
  const body = abs < 10 ? trim(abs.toFixed(1)) : String(Math.round(abs));
  return `${n < 0 ? "-" : ""}${body}ms`;
}

/** `pct(77.9)` gives `77.9%`, `pct(24.2, 0)` gives `24%`. */
export function pct(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "0%";
  const safeDigits = Math.max(0, Math.min(4, Math.trunc(digits)));
  return `${trim(n.toFixed(safeDigits))}%`;
}

/** `shortHash("sk-cg-8a4e...b1e7")` gives `sk-c...b1e7`. */
export function shortHash(value: string, head = 4, tail = 4): string {
  const clean = value.trim();
  if (!clean) return "";
  if (clean.length <= head + tail + 3) return clean;
  return `${clean.slice(0, head)}...${clean.slice(-tail)}`;
}

/** Joins conditional class names, skipping falsy entries. */
export function classNames(
  ...parts: Array<string | false | null | undefined>
): string {
  return parts.filter((part): part is string => Boolean(part)).join(" ");
}
