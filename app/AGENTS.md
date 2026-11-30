# app/ — Routes, Styling & Server Actions

Aturan ini melengkapi `../AGENTS.md`, `../THEME_SPEC.md`, dan `../CONSOLE_SPEC.md` untuk seluruh perubahan di bawah `app/`.

## 1. Struktur Route & Halaman
- Halaman baru: buat `app/<route>/page.tsx` dengan `export const metadata = pageMetadata({...})` (`lib/seo.ts`), tepat satu `<h1>`, landmarks, dan skip link.
- Halaman publik (`/` … `/contact`, legal): bungkus dengan `SiteHeader` + `SiteFooter` tanpa header ganda. Daftarkan rute publik ke `app/sitemap.ts` (saat ini 19 rute; `/admin`, `/_not-found`, dan `/api/*` sengaja di luar sitemap).
- Halaman konsol (`/dashboard`, `/models`, `/playground`, `/combos`, `/keys`, `/logs`, `/wallet`, `/tickets`, `/admin`, `/publisher`, `/providers`): gunakan `ConsoleShell` (`active="/<route>"`).
- Simpan `"use client"` hanya pada komponen yang benar-benar butuh state atau effects.

## 2. CSS, Token & Aurora Paper
- Gunakan CSS Modules co-located (`<name>.module.css`) dengan CSS custom properties dari `app/globals.css`. Jangan menulis raw hex, `rgb()`, atau `hsl()` di modul halaman dan jangan mengubah `app/globals.css` tanpa alasan desain sistem.
- Enam tema (`aurora` default, `daylight`, `archival`, `graphite`, `quant`, `sovereign`), key penyimpanan `cortexgate_theme` (jangan pakai `cg-theme`). Script bootstrap di `app/layout.tsx` wajib membaca `DEFAULT_THEME` (bukan literal string).
- Gunakan `--accent-text` untuk teks beraksen dan `--accent-ink` hanya di atas `--accent-primary`. Status `ok|info|warn|err` tidak boleh dipakai sebagai CTA, dan aksen tidak dipakai sebagai status.
- Tipografi: `--font-sans` (Inter) untuk UI & heading; `--font-mono`/`--font-code` (JetBrains Mono) + `tabular-nums` untuk angka, id, harga, hash, timestamp. Jangan set heading memakai font mono.
- Radius: ikuti token `--radius-card` (`12px`), `--radius-inner` (`8px`), `--radius-control` (`6px`), `--radius-tag` (`5px`), `--radius-pill` (`9999px`) di `app/globals.css`.
- Motion: tanpa efek scroll-reveal, entrance animation, atau glow; animasi hero hanya di `components/hero/engine.ts`, dan transisi tema menghormati `prefers-reduced-motion`.

## 3. Auth, RBAC & Server Actions
- `proxy.ts` mengalihkan 11 prefix konsol tanpa cookie `cg_session` ke `/auth` dan membatasi `/admin`, `/providers`, `/publisher` khusus role `admin` (plus HTTP Basic Auth opsional saat staging).
- Setiap Server Action (`app/*/actions.ts`) dan route API mutating WAJIB memulai handler dengan `await requireSession()` atau `await requireAdmin()` (`lib/auth-guard.ts`) lalu memvalidasi seluruh input di server (jangan pernah percaya nilai hidden field begitu saja).
- `redirect()` di Server Action harus dipanggil di luar blok `try/catch`. Panggil `invalidateConsoleCache()` (`lib/db/queries.ts`) setelah mutasi data konsol.
