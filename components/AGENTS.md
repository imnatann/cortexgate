# components/ — Kontrak UI & Aliran Data

Aturan ini melengkapi `../AGENTS.md` dan `../AGENT_CONTRACT.md` untuk seluruh komponen di bawah `components/`.

## 1. Aliran Data & Props
- Server Components memanggil `getConsoleData()` (`lib/db/queries.ts`, di-share via `React.cache()`) sekali per request lalu menurunkan data sebagai props.
- Client Components penerima props DILARANG mengimpor ulang fixture paralel dari `lib/data.ts` (misal jangan impor `modelById` ketika komponen sudah menerima `models` prop; bangun map turunan secara lokal).
- Angka turunan dihitung di halaman/komponen, bukan menambah field duplikat ke `lib/data.ts`.
- Jangan pernah meneruskan kredensial upstream unmasked ke prop komponen atau payload halaman mana pun.

## 2. Primitif & Aksesibilitas
- Rujuk `AGENT_CONTRACT.md` sebelum mengubah atau memanggil ekspor bersama (`ConsoleShell`, `SiteHeader`, `SiteFooter`, `HeroStage`, `Tabs`, `Toggle`, `CopyButton`, `Modal`, `Drawer`, `InlineNotice`, `StatusChip`, `SpendBar`, `CodeBlock`, `SearchDialog`, `SelectMenu`, `Pagination`, `ThemeSwitcher`, `ToastProvider`, `charts/*`, `icons.tsx`).
- Jangan modifikasi direktori fondasi (`components/console/`, `components/site/`, `components/hero/`, `components/ui/`) kecuali memang tugasnya menyentuh komponen sistem tersebut.
- Gunakan formatter dari `lib/format.ts` (`usd`, `compactTokens`, `ms`, `pct`, `shortHash`, `classNames`) alih-alih kalkulasi/format inline.
- Wajib keyboard-accessible: fokus terlihat jelas, `Escape` menutup overlay/modal/drawer/select menu, dan layout bebas horizontal overflow hingga lebar `390px`.
