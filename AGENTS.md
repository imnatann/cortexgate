# AGENTS.md — cortexgate-app

Pay-as-you-go multi-LLM gateway & pooled inference marketplace (Next.js 16 App Router, React 19, TypeScript, Drizzle ORM + PostgreSQL 17, CSS Modules). Baca `AGENT_CONTRACT.md` untuk signature komponen, `THEME_SPEC.md` untuk warna/token (pemenang konflik visual), `CONSOLE_SPEC.md` untuk shell, dan `STAGING.md` untuk environment staging.

Urutan otoritas dokumen: `THEME_SPEC.md` > `CONSOLE_SPEC.md` > `AGENT_CONTRACT.md` > `README.md` / `DESIGN.md`.

## 1. Perintah Utama (Node 20+)
- `npm run dev` / `npm run build` / `npm start` — Dev server (`:3000`), build produksi, dan server produksi.
- `npm run typecheck` — `tsc --noEmit` (gate statis cepat; repo ini tidak memakai ESLint/Biome).
- `npm test` — 65 unit tests tanpa DB (`tests/*.test.mts`). `npm run test:db` & `npm run test:e2e` butuh `DATABASE_URL` (cluster lokal: `npm run db:up` / `npm run db:down`).
- `npm run db:generate` / `db:migrate` / `db:seed` / `db:dump` / `db:restore` / `db:reseal` — skema Drizzle (`drizzle/`) & backup (`backups/`).
- `npm run staging:check` / `staging:setup` / `staging:reset` / `staging:dev` / `staging:build` / `staging:start` — isolasi environment `CORTEXGATE_ENV=staging`.

## 2. Peta Direktori Inti
- `app/` — 19 halaman di `app/sitemap.ts` + `/admin`, `/_not-found`, metadata routes, dan 7 API route (`/api/health`, `/api/metrics`, `/api/admin/metrics`, `/api/v1/{chat/completions,models,traces,announcements}`).
- `components/` — Komponen per fitur dan primitif `components/ui/` (jangan ubah fondasi `console/`, `site/`, `hero/`, `ui/` tanpa alasan jelas).
- `lib/` — Auth/RBAC (`auth.ts`, `auth-guard.ts`, `crypto.ts`), environment (`env.ts`), fixtures (`data.ts`), Drizzle (`db/`), upstream gateway (`providers/`), serta `cache.ts`, `rate-limit.ts`, `circuit-breaker.ts`, `idempotency.ts`, `observability.ts`, `queue.ts`, `server-health.ts`.
- `drizzle/` — Migrasi SQL `0000_*` … `0011_*` dari `lib/db/schema.ts` (konfigurasi di `drizzle.config.ts`).
- `public/` — Aset statis publik (`AGENTS.md` publik di `/AGENTS.md`, `llms.txt`, `deposit-qr.svg`); bukan kontrak internal.
- `scripts/`, `tests/`, `docs/screenshots/` — Skrip DB/staging, unit/integration/e2e test suites, dan 114 capture UI.

## 3. Invariants Non-Negotiable
- **Visual & Tema:** Tanpa Tailwind/UI kit/library animasi (Three.js hanya di `components/hero/engine.ts`). Gunakan CSS custom properties di `app/globals.css` (6 tema, `aurora` default, storage key `cortexgate_theme`) serta 4 deviasi WCAG di `THEME_SPEC.md`.
- **Auth & RBAC:** `proxy.ts` membatasi 11 prefix konsol (`/admin`, `/providers`, `/publisher` khusus `admin`), namun setiap Server Action & API mutating WAJIB memanggil `await requireSession()` atau `await requireAdmin()` terlebih dahulu dan memvalidasi input di server.
- **Kredensial & Isolasi Environment:** Seal kredensial upstream lewat `seal()`/`open()` (`lib/crypto.ts`) bila `CORTEXGATE_SECRET` aktif; page hanya boleh menerima bentuk masked (`loadProviderSettings()`). Patuhi `lib/env.ts` (`assertDatabaseMatchesEnv`, prefix `sk-cg-stg-*`, kebijakan outbound staging).
- **Uang & Batas Lapisan:** Simpan tarif/saldo sebagai `bigint` micro-USD; hitung tagihan gateway hanya lewat `resolvePrice()` (`lib/providers/billing.ts`). Panggilan network eksternal hanya di `lib/providers/` dan akses DB hanya di `lib/db/`, `lib/providers/settings.ts`, serta Server Actions terkait.
- **Aturan per-modul:** Baca `<subdir>/AGENTS.md` di `app/`, `components/`, `lib/db/`, dan `lib/providers/` saat mengubah modul terkait.
- **Kebijakan Memori:** Catat temuan ke markdown (`PROGRESS.md` atau spec relevan). Jangan gunakan Neo4j, Graphiti, atau MCP memory.

## 4. Verification Gates
1. `npm run typecheck` (exit 0) dan `npm test` (exit 0).
2. Untuk perubahan UI/route atau pra-rilis: `npm run build` (exit 0) + cek browser pada viewport `1440`, `1024`, `768`, `390` (tema terang & gelap, fokus keyboard, `Escape` overlay, 0 horizontal overflow).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
