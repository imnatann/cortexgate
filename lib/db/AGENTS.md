# lib/db/ — Skema Drizzle, Uang, Kredensial & Migrasi

Aturan ini melengkapi `../AGENTS.md` untuk perubahan pada skema, query, seed, dan migrasi (`drizzle/`).

## 1. Tipe Uang & Waktu
- Seluruh tarif USD-per-1M-token dan saldo WAJIB memakai kolom `bigint` micro-USD (`pool_in_micros`, `pool_out_micros`, `list_in_micros`, `list_out_micros`, `spend_micros`, `reserved_micros`, `balance_after`, `amount_micros`, `price_ceiling_micros`), bukan float atau `integer` (`int4` mentok di `$2,147`). Konversi dilakukan di batas `lib/db/map.ts`.
- Kolom string tampilan (`traces.time`, `ledger_entries.date`, `api_keys.last_used`, `api_keys.created_at`) tetap `text`; pengurutan memakai `recorded_at` (`timestamptz`).
- `models.provider` sengaja tanpa FK ke `providers.id` agar katalog fixture seperti `qwen` tetap valid.

## 2. Lapisan Akses, Transaksi & Cache
- `lib/db/queries.ts` adalah satu-satunya read layer konsol (`getConsoleData()`, `queryTracesCursor()`, `getDb()`, `getReadDb()`), dengan fallback otomatis ke fixture `lib/data.ts` jika `DATABASE_URL` kosong (kecuali mode staging dengan `REQUIRE_DATABASE` atau endpoint gateway yang butuh DB).
- Pertahankan operasi multi-tabel atomik di dalam `db.transaction()` dan gunakan `pg_advisory_xact_lock` untuk operasi berantai/berbatas kapasitas (contoh: rantai saldo `recordDeposit` dan batas akun per static IP).
- Setelah mutasi lewat Server Actions (`app/*/actions.ts`), panggil `invalidateConsoleCache()`—jangan invalidate cache konsol di dalam gateway hot-path (`settle()`).

## 3. Kredensial, Key & Isolasi Environment
- Kredensial provider di-encrypt via `seal()`/`open()` (`lib/crypto.ts`, prefix `enc:v1:`) saat `CORTEXGATE_SECRET` diset. Rotasi secret wajib lewat `CORTEXGATE_SECRET_OLD=... CORTEXGATE_SECRET=... npm run db:reseal` (satu transaksi).
- API key diverifikasi lewat SHA-256 (`lib/db/keys.ts`: `hashKey`, `verifyKey`), dan staging wajib tersegregasi pada prefix `sk-cg-stg-*`.
- `getDb()` & `getReadDb()` menjalankan `assertDatabaseMatchesEnv()` (`lib/env.ts`) untuk mencegah database produksi tercampur staging.

## 4. Migrasi & Tooling
- DILARANG mengedit file SQL migrasi yang sudah di-commit di `drizzle/` (`0000_*` … `0011_*`). Ubah `lib/db/schema.ts` lalu jalankan `npm run db:generate` dan pastikan `ALTER TABLE` menyertakan `SET lock_timeout = '5s';` serta pola Expand-and-Contract.
- Catatan penting: `drizzle-kit` hanya membaca `.env` (bukan `.env.local`), sedangkan app & `db:seed` membaca keduanya.
