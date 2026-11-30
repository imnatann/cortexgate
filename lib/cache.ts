/**
 * Bounded LRU cache-aside with per-entry TTL and single-flight request coalescing
 * to prevent thundering-herd DB stampedes on hot gateway metadata reads.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private hits = 0;
  private misses = 0;

  constructor(
    private readonly defaultTtlMs: number,
    private readonly maxEntries = 512,
  ) {}

  get(key: string, now = Date.now()): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= now) {
      this.entries.delete(key);
      this.misses += 1;
      return undefined;
    }
    // Refresh insertion order to maintain LRU eviction semantics.
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs, now = Date.now()): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) this.entries.delete(oldestKey);
    }
    this.entries.set(key, { value, expiresAt: now + Math.max(1, ttlMs) });
  }

  /**
   * Cache-aside helper: serves warm hits immediately and deduplicates concurrent
   * cache misses for the same key into a single loader invocation.
   */
  async getOrLoad(key: string, loader: () => Promise<T>, ttlMs = this.defaultTtlMs): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;

    const existing = this.inFlight.get(key);
    if (existing) return existing;

    const pending = loader()
      .then((value) => {
        if (value !== undefined && value !== null) {
          this.set(key, value, ttlMs);
        }
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, pending);
    return pending;
  }

  invalidate(key: string): void {
    this.entries.delete(key);
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }

  stats(): { size: number; hits: number; misses: number } {
    return { size: this.entries.size, hits: this.hits, misses: this.misses };
  }
}

export const keyLookupCache = new TtlCache<unknown>(10_000, 1024);
export const catalogCache = new TtlCache<unknown>(30_000, 256);
export const providerCache = new TtlCache<unknown>(15_000, 64);

export function invalidateGatewayCaches(scope?: "keys" | "catalog" | "providers"): void {
  if (!scope || scope === "keys") keyLookupCache.clear();
  if (!scope || scope === "catalog") catalogCache.clear();
  if (!scope || scope === "providers") providerCache.clear();
}
