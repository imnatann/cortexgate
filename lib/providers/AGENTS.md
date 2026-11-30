# lib/providers/ — Adapter Upstream, Gateway, Billing & Egress

Aturan ini melengkapi `../AGENTS.md` untuk seluruh logika adapter, routing gateway, concurrency, billing, dan egress IP.

## 1. Pola Adapter & Batas Network
- Satu cara menambah upstream: implementasikan `ProviderAdapter` (`types.ts`, atau pakai `createOpenAiAdapter` di `openai.ts`), daftarkan tepat satu entri di `PROVIDERS` (`registry.ts`), dan lengkapi `<PREFIX>_BASE_URL` / `<PREFIX>_API_KEY` (atau baris `gateway_providers`). Jangan membuat cabang `if/else` per provider di route handler.
- Seluruh HTTP eksternal upstream (termasuk OAuth device flow di `oauth.ts` dengan timeout 8 detik) hanya boleh berada di `lib/providers/`.

## 2. Resolusi Konfigurasi & Keamanan Kredensial
- Urutan resolusi per request (`settings.ts`): baris DB `gateway_providers` → env vars → kosong (`baseUrl` kosong di DB mewarisi `<PREFIX>_BASE_URL`; akun `enabled` pertama mengalahkan `<PREFIX>_API_KEY`).
- Gunakan `loadProviderSettings()` untuk halaman UI (selalu mengembalikan kredensial masked) dan `resolveConfig()` khusus untuk eksekusi gateway.
- Jangan meneruskan URL proxy internal/cloud-metadata/link-local yang ditolak validator `egress.ts`.

## 3. Penegakan Gateway, Failover & Billing
- Penegakan berurutan sebelum mengirim ke upstream (`gateway.ts`): serving flag (`503 model_disabled`), concurrency limiter (`concurrency.ts`, `429`), circuit breaker (`lib/circuit-breaker.ts`), idempotency non-streaming (`lib/idempotency.ts`), reservasi kuota atomik, dan egress dispatcher (`egress.ts`).
- Hitung biaya HANYA via `resolvePrice()` dan `costMicros()` (`billing.ts`), bukan perkalian manual rate pool. Hop yang gagal/terblokir menagih `0` dan mencatat status `BLOCKED`; jika combo failover berhasil di langkah kedua, hop yang menjawab adalah yang menagih (`FAILOVER`). Pastikan `traces.ask_pct` cocok dengan harga yang dibebankan.
- Saat `CORTEXGATE_ENV=staging`, patuhi `isUpstreamHostAllowedInStaging()` (`lib/env.ts`) — mode default `simulated` harus memblokir panggilan vendor live.
