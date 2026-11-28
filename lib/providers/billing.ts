/**
 * Price resolution and token cost. A provider's `askPct` is a discount off the official list price,
 * so a request billed at ask costs `list × (1 − askPct/100)`; a request with no ask falls back to
 * the pool rate the model row carries.
 */

export interface Price {
  inMicros: number;
  outMicros: number;
  /** The discount applied; null when billing at pool. */
  askPct: number | null;
  source: "ask" | "pool";
}

export interface PriceInput {
  poolInMicros: number;
  poolOutMicros: number;
  listInMicros: number;
  listOutMicros: number;
  askPct: number | null;
}

export function resolvePrice(input: PriceInput): Price {
  // A percentage outside 0–99.9 is a data error, not a discount: bill the pool rate instead.
  const { askPct } = input;
  const pct =
    askPct !== null && Number.isFinite(askPct) && askPct >= 0 && askPct <= 99.9 ? askPct : null;
  if (pct === null || input.listInMicros <= 0 || input.listOutMicros <= 0) {
    return {
      inMicros: input.poolInMicros,
      outMicros: input.poolOutMicros,
      askPct: null,
      source: "pool",
    };
  }

  const factor = 1 - pct / 100;
  // A rate that rounds to zero would make a priced model free, so keep it at one micro-USD.
  return {
    inMicros: input.poolInMicros > 0 ? Math.max(1, Math.round(input.listInMicros * factor)) : 0,
    outMicros: input.poolOutMicros > 0 ? Math.max(1, Math.round(input.listOutMicros * factor)) : 0,
    askPct: pct,
    source: "ask",
  };
}

export function costMicros(price: Price, tokensIn: number, tokensOut: number): number {
  return Math.round((tokensIn * price.inMicros + tokensOut * price.outMicros) / 1_000_000);
}
