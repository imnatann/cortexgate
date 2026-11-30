/**
 * Per-provider circuit breaker (`closed` -> `open` -> `half_open`) and jittered
 * exponential backoff to prevent cascading upstream outage failures.
 */

export type CircuitState = "closed" | "open" | "half_open";

export interface BreakerOptions {
  failureThreshold?: number;
  cooldownMs?: number;
}

interface ProviderBreakerEntry {
  state: CircuitState;
  failures: number;
  openedAtMs: number;
  halfOpenInFlight: boolean;
  lastError?: string;
}

export class CircuitBreakerRegistry {
  private readonly entries = new Map<string, ProviderBreakerEntry>();
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;

  constructor(options: BreakerOptions = {}) {
    this.failureThreshold = Math.max(1, options.failureThreshold ?? 5);
    this.cooldownMs = Math.max(500, options.cooldownMs ?? 30_000);
  }

  private entry(providerId: string): ProviderBreakerEntry {
    let existing = this.entries.get(providerId);
    if (!existing) {
      existing = { state: "closed", failures: 0, openedAtMs: 0, halfOpenInFlight: false };
      this.entries.set(providerId, existing);
    }
    return existing;
  }

  /**
   * Returns true if a request may proceed; opens to `half_open` after cooldown for one probe.
   */
  canPass(providerId: string, nowMs = Date.now()): boolean {
    const item = this.entry(providerId);
    if (item.state === "closed") return true;

    if (item.state === "open") {
      if (nowMs - item.openedAtMs >= this.cooldownMs) {
        item.state = "half_open";
        item.halfOpenInFlight = true;
        return true;
      }
      return false;
    }

    // Half-open allows one concurrent probe to avoid hammering a recovering upstream.
    if (!item.halfOpenInFlight) {
      item.halfOpenInFlight = true;
      return true;
    }
    return false;
  }

  recordSuccess(providerId: string): void {
    const item = this.entry(providerId);
    item.state = "closed";
    item.failures = 0;
    item.openedAtMs = 0;
    item.halfOpenInFlight = false;
    item.lastError = undefined;
  }

  recordFailure(providerId: string, reason?: string, nowMs = Date.now()): CircuitState {
    const item = this.entry(providerId);
    item.halfOpenInFlight = false;
    item.lastError = reason?.slice(0, 180);

    if (item.state === "half_open") {
      item.state = "open";
      item.openedAtMs = nowMs;
      return item.state;
    }

    item.failures += 1;
    if (item.failures >= this.failureThreshold) {
      item.state = "open";
      item.openedAtMs = nowMs;
    }
    return item.state;
  }

  stateOf(providerId: string, nowMs = Date.now()): CircuitState {
    const item = this.entry(providerId);
    if (item.state === "open" && nowMs - item.openedAtMs >= this.cooldownMs) {
      return "half_open";
    }
    return item.state;
  }

  snapshot(nowMs = Date.now()): Record<string, { state: CircuitState; failures: number; lastError?: string }> {
    const out: Record<string, { state: CircuitState; failures: number; lastError?: string }> = {};
    for (const [id, item] of this.entries.entries()) {
      out[id] = {
        state: this.stateOf(id, nowMs),
        failures: item.failures,
        ...(item.lastError ? { lastError: item.lastError } : {}),
      };
    }
    return out;
  }

  reset(): void {
    this.entries.clear();
  }
}

export const upstreamBreakers = new CircuitBreakerRegistry({
  failureThreshold: 5,
  cooldownMs: 30_000,
});

/**
 * Full-jitter exponential backoff in milliseconds for safe, idempotent retries.
 */
export function jitteredBackoffMs(attempt: number, baseMs = 150, capMs = 5_000): number {
  const ceiling = Math.min(capMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  return Math.max(10, Math.round(Math.random() * ceiling));
}
