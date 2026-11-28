# AGENTS.md

Operating notes for coding agents in `cortexgate-app`. Read this before touching code, then read
`AGENT_CONTRACT.md` for exact prop signatures.

## 1. What this project is

A concept site for a pay-as-you-go multi-LLM gateway and pooled inference marketplace, built as a
Next.js App Router app. Every metric, rate, balance, key, trace, and payout is a typed fixture in
`lib/data.ts`. A Postgres schema of fifteen tables exists: eleven data tables read through
`lib/db/queries.ts` by the console and public routes, three gateway-config tables read by
`lib/providers/settings.ts` for `/providers`, `/status` and the gateway, and `console_users` for the
console sign-in. Twelve routes read Postgres
server-side: `/`, `/auth`, `/combos`, `/dashboard`, `/keys`, `/logs`, `/models`, `/playground`,
`/providers`, `/publisher`, `/status` and `/wallet`. Scalar aggregates and chart series stay
fixtures, the remaining routes are static pages with no table data, and playground completions and key
rotation are local React state. The console is login-gated: `proxy.ts` redirects every console route
to `/auth` without a session cookie, and each write action calls `requireSession()` itself. There is
no payment rail. The
gateway endpoint does stream SSE and, when an upstream credential is configured, really calls it;
with no provider configured its completion text is simulated and labeled as such. It verifies API
keys by SHA-256 hash, enforces per-model serving, per-provider concurrency and ask-price billing, and
fails a combo over to its second step once. With no `DATABASE_URL`, those twelve routes fall back to
the fixtures (and the provider config to the environment) too.

Do not add network calls outside `lib/providers/` (upstream and the CodeBuddy device flow) and the
database access in `lib/db/`, `lib/providers/settings.ts`, and the server actions in
`app/providers/`, `app/combos/`, `app/keys/`, `app/publisher/` and `app/wallet/`.

## 2. Run

| Command | Effect |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm run build` | Production build (`next build`) |
| `npm start` | Serve the build (`next start`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Generate SQL migrations from `lib/db/schema.ts` into `drizzle/` |
| `npm run db:migrate` | Apply pending migrations (needs `DATABASE_URL`) |
| `npm run db:seed` | Load the fixtures into every table, plus the `demo@cortexgate.ai` operator (needs `DATABASE_URL`) |
| `npm run db:dump` | `pg_dump` the local cluster into `backups/cortexgate-<utc>.sql` |
| `npm run db:restore` | Restore a dump into the cluster: `npm run db:restore -- backups/<file>.sql` (overwrites rows) |
| `npm run db:reseal` | Re-encrypt every sealed credential from `CORTEXGATE_SECRET_OLD` to `CORTEXGATE_SECRET` in one transaction |
| `npm test` | Unit suites: adapters, auth, billing, concurrency, keys, policy, refresh, SSE (40 tests, no database) |
| `npm run test:db` | Integration suites against `DATABASE_URL` (10 tests; skipped when unset) |
| `npm run test:e2e` | The streaming route end to end against a mock upstream (4 tests; skipped when unset) |

Node 20+ required. The site runs on fixtures with no environment file; `DATABASE_URL` is needed only
by `db:migrate`, `db:seed`, `db:dump`, `db:restore`, `test:db`, `test:e2e` and the twelve routes'
server-side read.

## 3. Stack

| Package | Version |
|---|---|
| next | 16.4.6 |
| react | 19.3.1 |
| react-dom | 19.3.1 |
| three | 0.187.0 |
| drizzle-orm | ^0.45.4 |
| pg | ^8.23.1 |
| typescript (dev) | ^5.9.0 |
| drizzle-kit (dev) | ^0.31.11 |
| tsx (dev) | ^4.23.15 |
| @types/node (dev) | ^24.0.0 |
| @types/react (dev) | ^19.0.0 |
| @types/react-dom (dev) | ^19.0.0 |
| @types/three (dev) | ^0.187.0 |

No Tailwind. No UI kit. No animation library. Styling is CSS Modules plus the global token layer in
`app/globals.css`. `three` is used only by the hero (`components/hero/engine.ts`).

## 4. Directory map

| Path | Contents |
|---|---|
| `app/` | One folder per route with `page.tsx` plus co-located `*.module.css`; global tokens in `globals.css`; `layout.tsx`; metadata routes |
| `app/providers/` | `page.tsx` (dynamic console route, reads `loadProviderSettings()`), `actions.ts` (six server actions: `addAccount`, `bulkAddAccounts`, `setAccountStatus`, `deleteAccount`, `saveProviderSettings`, `saveModelSettings`), `providers.module.css` |
| `app/combos/` | `actions.ts`: `saveCombo` (one transaction over `combos` + `combo_steps`) and `deleteCombo` |
| `app/keys/` | `actions.ts`: `createKey` (returns the one-time secret) and `revokeKey` |
| `app/publisher/` | `actions.ts`: `setNodeActive` |
| `app/wallet/` | `actions.ts`: `recordDeposit` (chains `balance_after` under an advisory lock) |
| `components/brand/` | `Logo.tsx` |
| `components/site/` | `SiteHeader.tsx`, `SiteFooter.tsx` (public routes) |
| `components/console/` | `ConsoleShell.tsx` (sidebar, topbar, mobile drawer, `main#main`) |
| `components/hero/` | `HeroStage.tsx` plus the Three.js `engine.ts` and its module CSS |
| `components/ui/` | `Tabs`, `Toggle`, `CopyButton`, `Modal`, `Drawer`, `InlineNotice`, `StatusChip`, `SpendBar`, `CodeBlock`, `SearchDialog`, `ThemeSwitcher`, `icons.tsx`, `charts/` (`Sparkline`, `AreaChart`, `BarChart`) |
| `components/<route>/` | Feature components, one folder per console/feature route: landing, auth, dashboard, models, playground, combos, keys, logs, wallet, publisher, providers, docs, status |
| `components/providers/` | `ProvidersManager` (tab list with `missing` chips), `ProviderSettingsPanel` (base URL, enabled, ask %, max concurrency), `AccountsPanel` (add, bulk paste, enable/disable/delete), `ModelTable` (serving toggle, ask %) |
| `lib/` | `data.ts` (fixtures), `format.ts` (formatters), `seo.ts` (`SITE_NAME`, `SITE_URL`, `absoluteUrl`, `pageMetadata`), `themes.ts` (theme registry: six ids, `aurora` default), `crypto.ts` (`seal`/`open`: AES-256-GCM for provider credentials when `CORTEXGATE_SECRET` is set; both take an optional passphrase for re-sealing), `auth.ts` (`hashPassword`, `verifyPassword`, `validateCredentials`, `signSession`, `readSession`, `sessionCookieOptions`; no `next/headers` so `proxy.ts` can import it), `auth-guard.ts` (`requireSession`), `combos/policy.ts` (the policy types, defaults and validators shared by the grid and `saveCombo`) |
| `lib/db/` | `schema.ts` (Drizzle tables: `providers`, `models`, `combos`, `combo_steps`, `traces`, `ledger_entries`, `publisher_nodes`, `pops`, `status_regions`, `policy_rows`, `api_keys`, plus the gateway config tables `gateway_providers`, `gateway_provider_accounts`, `gateway_provider_models` and `console_users`), `map.ts` (row ↔ fixture types), `queries.ts` (the console loader: `getConsoleData`), `keys.ts` (`hashKey`, `newKeySecret`, `displayPrefix`, `demoSecret`, `verifyKey`), `reseal.ts` (`resealCredentials`), `seed.ts` |
| `lib/providers/` | Upstream adapters: `types.ts` (`ProviderAdapter` contract, `ProviderEvent`), `sse.ts` (de-frame and frame SSE), `openai.ts` (`createOpenAiAdapter` for Chat-Completions upstreams), `anthropic.ts` (Messages envelope), `responses.ts` ([OI] Responses API), `registry.ts` (the six providers plus selection), `gateway.ts` (upstream call, SSE translation, billing, trace, serving gate and failover), `settings.ts` (DB-first config with env fallback: `loadProviderSettings` for pages, `resolveConfig` for the gateway, `maskCredential`), `billing.ts` (`resolvePrice`, `costMicros`), `concurrency.ts` (in-process per-provider limiter), `oauth.ts` (CodeBuddy device flow: `startDeviceFlow`, `pollDeviceFlow`) |
| `tests/` | `*.test.mts` unit suites (adapters, billing, concurrency, keys, SSE); `integration/*.test.mts` needs `DATABASE_URL` |
| `scripts/` | `db-dump.sh`, `db-restore.sh`, `db-reseal.ts` behind `npm run db:dump` / `db:restore` / `db:reseal` |
| `docs/screenshots/` | 114 full-page captures (19 page routes x 6 themes, 1440x900, captured 2026-11-28 from `npm start` while signed in) plus the index README |
| `drizzle/` | Generated SQL migrations (`0000_sharp_shockwave.sql` … `0009_red_lyja.sql`) plus `meta/` |
| `drizzle.config.ts` | drizzle-kit config; reads `DATABASE_URL` |
| `public/` | Published static files: `AGENTS.md` (served at `/AGENTS.md`), `llms.txt` (served at `/llms.txt`), `deposit-qr.svg`. The `AGENTS.md` here is the agent brief for visitors, not this internal contract |

Spec docs, and which wins:

| Doc | Owns |
|---|---|
| `THEME_SPEC.md` | Palettes, token names, theme registry, switcher. Wins on any colour or theme conflict. |
| `CONSOLE_SPEC.md` | Shell, layout, radii, type scale, component primitives. Wins over `AGENT_CONTRACT.md` on layout. |
| `AGENT_CONTRACT.md` | Shared imports, prop signatures, data exports, global classes, copy rules, a11y rules |
| `DESIGN.md` | Original brief and dials. Historical context only. |

Conflict order: `THEME_SPEC.md` > `CONSOLE_SPEC.md` > `AGENT_CONTRACT.md` > `README.md`/`DESIGN.md`.

**One way to add an upstream.** A new provider is an adapter (or `createOpenAiAdapter`) plus one
`PROVIDERS` entry in `lib/providers/registry.ts` plus `<PREFIX>_BASE_URL` and `<PREFIX>_API_KEY` —
or, instead of the env pair, a `gateway_providers` row and accounts edited at `/providers`. Never a
branch inside the route: the route sees only `ProviderAdapter`.

## 5. Routes

`app/sitemap.ts` declares 18 public routes. The build renders 25 routes: those 18, the five metadata
routes (`sitemap.xml`, `robots.txt`, `icon.svg`, `opengraph-image`, `twitter-image`), `/_not-found`
(deliberately outside the sitemap), and the gateway API route. Twelve routes read Postgres
server-side — `/`, `/auth`, `/combos`, `/dashboard`, `/keys`, `/logs`, `/models`, `/playground`,
`/providers`, `/publisher`, `/status`, `/wallet`; all twelve are `force-dynamic` sitemap routes, and
the other six sitemap routes are static. `proxy.ts` is not a route.

| Route | Shell | What it is |
|---|---|---|
| `/` | site header/footer | Landing: 3D warp hero, live routing console, architecture bento, credits estimator, FAQ |
| `/dashboard` | console | Overview: KPIs, throughput chart, active combos, live trace table. Reads `getConsoleData()` server-side |
| `/models` | console | Orderbook: search, category filters, sort, list-price toggle, model inspector. Reads the orderbook server-side (`getConsoleData`) |
| `/playground` | console | Arena: single, side-by-side and combo modes with simulated streaming |
| `/combos` | console (via `CombosStudio`) | Studio: fallback chain editor, blended rate, routing and caching policy. Reads `getConsoleData()`; `saveCombo` writes `combos` and `combo_steps` in one transaction |
| `/keys` | console | API keys: create (one-time secret), rotate (local), revoke, spend caps, rate limits. Reads `getConsoleData()`; `createKey` and `revokeKey` write `api_keys` |
| `/providers` | console | Upstream config: tab per adapter with `missing` chip, settings form (base URL, enabled, ask %, max concurrency), account panel (add, bulk paste JSON, enable/disable/delete), per-model serving and ask table. Reads the gateway tables via `loadProviderSettings()` and `getConsoleData()` server-side; its server actions write the three gateway tables |
| `/logs` | console | Request traces: filters, CSV export, timing waterfall, settlement breakdown. Reads `getConsoleData()` server-side |
| `/wallet` | console (via `WalletView`) | Credits wallet: amount and rail selection, token yield, deposit simulation, ledger. Reads `getConsoleData()` server-side; `recordDeposit` writes a `ledger_entries` row |
| `/api/v1/chat/completions` | API | The API write path: resolves a combo or model, bills at `resolvePrice` (ask when set, else pool), inserts a `traces` row, adds to `api_keys.spend_micros` and credits the provider's earnings in one transaction; streams SSE when `stream: true`. Enforces the serving gate (503), per-provider concurrency (429), and one failover attempt on a combo's second step. Keys are verified by SHA-256 hash against `api_keys.key_hash`; `GET` lists the adapters |
| `/publisher` | console (via `PublisherView`) | Publisher console: earnings, payout settings, capacity nodes. Reads `getConsoleData()`; `setNodeActive` writes the node's pause state |
| `/auth` | standalone (logo + `ThemeSwitcher`) | Split sign in / sign up backed by `console_users`: scrypt hashes, an HMAC session cookie, `next` redirect. OAuth buttons are labelled as unwired. Unmatched by the proxy so it stays reachable |
| `/docs` | site header/footer | Docs: quickstart, three API surfaces, coding agent setup, live code panel |
| `/status` | site header/footer | Edge topology, 90-day uptime, pool health, zero-retention attestation. Reads `getConsoleData()` server-side |
| `/about` | site header/footer | Product definition, routing mechanics, publisher model, retention stance |
| `/contact` | site header/footer | Support, security disclosure and press addresses |
| `/terms` | site header/footer | Legal copy for prepaid, per-token billing |
| `/privacy` | site header/footer | Privacy policy and retention windows |
| `/refund-policy` | site header/footer | Refund policy for prepaid credits |
| `sitemap.xml` | metadata route | `app/sitemap.ts` |
| `robots.txt` | metadata route | `app/robots.ts`, points at the sitemap |
| `icon.svg` | metadata route | `app/icon.svg` favicon |
| `opengraph-image` | metadata route | `app/opengraph-image.tsx`, 1200x630 PNG |
| `twitter-image` | metadata route | `app/twitter-image.tsx`, re-exports the OG image |
| `/_not-found` | standalone | 404 with routes back into the product (`app/not-found.tsx`) |

## 6. Design system rules

Non-negotiable. Each one is enforced by `THEME_SPEC.md`, `CONSOLE_SPEC.md`, or `app/globals.css`.

- **Tokens only.** Every visual value comes from a CSS custom property declared on `:root` and
  overridden per `[data-theme="<id>"]` in `app/globals.css`. Never write a raw hex, rgb, or hsl in
  page CSS or modules. Use `--accent-text` for accent-coloured text and `--accent-ink` only for ink
  printed on `--accent-primary`.
- **Six themes, `aurora` default.** `aurora` (light, luminous halftone: near-black
  `--accent-primary`, colour in `--accent-text`), `daylight` (light), `archival` (light),
  `graphite`, `quant`, `sovereign` (dark). Storage key `cortexgate_theme`; the legacy `cg-theme` key
  is retired and must not reappear. `<html>` carries both `data-theme` and `data-scheme`; the inline
  bootstrap script in `app/layout.tsx` sets them before first paint and falls back to
  `DEFAULT_THEME` — never a literal id, so the script and the rendered attribute cannot disagree.
- **Type.** Inter (`--font-sans`) for UI and headings. JetBrains Mono (`--font-mono` /
  `--font-code`) for every number, id, price, hash, and timestamp, with `tabular-nums`. Never set a
  heading in mono.
- **Zero radius everywhere.** `--radius-card`, `--radius-inner`, `--radius-control`, `--radius-tag`,
  `--radius-pill` are all `0`; no component sets `border-radius`. No pills, no rounded chips.
- **One interactive accent, four status families.** `ok`, `info`, `warn`, `err` each have `-ink`,
  `-bg`, `-border`. Status colour is never a CTA and the accent is never a status. No solid white
  or solid black status chips.
- **One `h1` per page**, unique `metadata` title per route, landmarks and a skip link.
- **Four documented WCAG deviations** in `THEME_SPEC.md` are the only allowed palette departures:
  adjusted `--ink-muted` per theme, graphite `--accent-ink` (dark ink instead of white), dark status
  `-bg` values pre-composited over their surface, and aurora `--accent-text` at `#B84A1E` instead of
  the palette's `#E06B38`, which measures 3.32:1 on `--bg-surface`. Do not "fix" them and do not add
  others.
- **Money is bigint micro-USD; one data-access layer.** Store USD-per-1M-token rates and balances as
  `bigint` micro-USD columns (`pool_in_micros` and friends), never as a float or an `integer` —
  int4 caps at $2,147. `lib/db/map.ts` converts at the boundary. Display-only date and time strings
  (`traces.time`, `ledger_entries.date`, `api_keys.last_used`, `api_keys.created_at`) stay `text`.
  `lib/db/queries.ts` is the console loader. Database writes live in the gateway
  (`lib/providers/gateway.ts`, inside one transaction), the provider config loader
  (`lib/providers/settings.ts`), and the server actions in `app/providers/`, `app/combos/`,
  `app/keys/`, `app/publisher/` and `app/wallet/`. Upstream HTTP lives only in `lib/providers/`,
  through the adapter contract (plus the device flow in `oauth.ts`). Never add a fetch or database
  call anywhere else.
- **Provider config is database-first, environment-second.** Per provider the resolution order is
  database row → env vars → nothing: an empty `baseUrl` on a row inherits `<PREFIX>_BASE_URL` rather
  than meaning "unset", and the first `status = "enabled"` account's credential beats
  `<PREFIX>_API_KEY`. `loadProviderSettings()` in `lib/providers/settings.ts` is page-safe and
  returns masked credentials only; `resolveConfig(adapter)` is gateway-only and returns the real
  key. A credential never leaves the server unmasked — not in a prop, not in a page payload.
- **Every write action calls `requireSession()` first, then validates its own input.** `proxy.ts`
  gates the console pages, but the actions must not depend on it: each one starts with
  `await requireSession()` (which throws, never silently no-ops) and then checks the ids, enums and
  numbers it receives and derives what it can server-side. Never trust a hidden field to carry
  authority.
- **Money is billed from `resolvePrice`.** The gateway prices a request through
  `lib/providers/billing.ts` — ask when one is set, pool otherwise — and never multiplies a raw
  pool rate by hand. The trace's `ask_pct` must match the price actually charged.
- **A credential is sealed when `CORTEXGATE_SECRET` is set.** Write it through `seal()` from
  `lib/crypto.ts` and read it through `open()`; the sealed `enc:v1:` form is what goes to Postgres.
  Unset, the value passes through unchanged — never a reason to store a real key. Rotating the secret
  means `CORTEXGATE_SECRET_OLD=<current> CORTEXGATE_SECRET=<new> npm run db:reseal`; it is one
  transaction, so a wrong old secret writes nothing.
- **No scroll-reveal effects, no entrance animations, no glow.** One cinematic moment (the hero);
  theme switches transition colour only, and `prefers-reduced-motion` removes it.

## 7. Component and data API

Full signatures, prop names, and global class names: `AGENT_CONTRACT.md`. Do not modify foundation
files (`components/console`, `components/site`, `components/hero`, `components/ui`, `lib/`).

Server components call `getConsoleData()` once and pass rows down; `React.cache()` makes the page
and its children share one load per request. Client components receive rows as props and must not
import the entities they are given — no `modelById` fixture import alongside a `models` prop.

| Export | Module | Role |
|---|---|---|
| `ConsoleShell` (default) | `components/console/ConsoleShell` | Console page frame: sidebar, topbar, `main#main` |
| `SiteHeader`, `SiteFooter` | `components/site/*` | Public page frame |
| `HeroStage` | `components/hero/HeroStage` | 100svh Three.js hero, children in lower third |
| `Logo`, `ThemeSwitcher` | `components/brand`, `components/ui` | Brand mark; theme popover |
| `Tabs`, `Toggle`, `CopyButton`, `Modal`, `Drawer`, `InlineNotice` | `components/ui/*` | Primitives |
| `StatusChip`, `SpendBar`, `CodeBlock`, `SearchDialog` | `components/ui/*` | Status tag, cap bar, highlighted code, command palette |
| `Sparkline`, `AreaChart`, `BarChart` | `components/ui/charts/*` | Charts fed from `lib/data.ts` series |
| `RouteIcon`, `KeyIcon`, `LedgerIcon`, `ShieldIcon`, `GlobeIcon`, `TerminalIcon`, `LayersIcon`, `CopyIcon`, `SearchIcon`, `SunIcon`, `MoonIcon`, `CloseIcon`, `MenuIcon`, `CheckIcon`, `ChevronDownIcon`, `PauseIcon`, `PlayIcon`, `RefreshIcon`, `WalletIcon`, `GaugeIcon`, `LockIcon`, `ServerIcon`, `CodeIcon` | `components/ui/icons` | Icons |
| `usd`, `compactTokens`, `ms`, `pct`, `shortHash`, `classNames` | `lib/format` | Formatters, always preferred over inline math |
| `pageMetadata`, `absoluteUrl`, `SITE_NAME`, `SITE_URL` | `lib/seo` | Route metadata and absolute URLs |

`lib/data.ts` value exports: `models`, `modelById`, `providers`,
`totalPoolNodes`, `combos`, `traces`, `balanceUsd`, `starterGrantUsd`, `monthlyPlanUsd`,
`spend30dUsd`, `savedLifetimeUsd`, `savedLifetimePct`, `claudeTokensUnlocked`, `ledger`, `nodes`,
`publisherKpi`, `statusHeadline`, `statusRegions`, `policyRows`,
`traceWaterfall`, `keyRows`, `keysSpendTotal`, `docsNav`, `docsSurfaces`, `playgroundPresets`,
`faqs`, `hourlyLabels`, `tokenSeries`, `revenueSeries`, `latencySeries`, `publisherEarnings`,
`dashboardKpi`, `catalogModelCount`. It also exports the types `Model`, `Provider`, `Combo`,
`Trace`, `LedgerRow`, `PublisherNode`, `Pop`, `StatusRegion`, `Faq`, `ApiKeyRow`, `DocsNavGroup`,
`PlaygroundPreset`, `PolicyRow`, `TraceWaterfall`. Read the file before using a field; never invent
a parallel fixture when a field exists.

## 8. Adding a page

1. Create `app/<route>/page.tsx` with `export const metadata = seo.pageMetadata({...})` and exactly
   one `<h1>`.
2. Add `app/<route>/<name>.module.css` next to it. Tokens only, no raw colours. Never edit
   `app/globals.css`.
3. Console route: wrap content in `ConsoleShell` with `active="/<route>"`; feature components may
   own the shell. Public route: `SiteHeader` plus `SiteFooter`. Do not render a second header.
4. Take data from `lib/data.ts` and formatting from `lib/format.ts`. Derived numbers are computed in
   the page, not added to the fixture file.
5. Add the route to the `routes` array in `app/sitemap.ts` with a `changeFrequency` and priority.
6. Keep `"use client"` only on components that need state or effects.

## 9. Verification gates

| Gate | Pass condition |
|---|---|
| `npm run typecheck` | Exit 0, no errors |
| `npm run build` | Exit 0, every route rendered; the twelve data routes and the API route report `ƒ (Dynamic)`, the other 12 static |
| Browser check | Load the changed route at 1440, 1024, 768, 390; check both a light and a dark theme; keyboard focus, Escape on overlays, no horizontal overflow at 390 |

Do not report a change as done on the strength of reading the code.

## 10. Known drift

Resolved for themes on 2026-11-28: `CONSOLE_SPEC.md` section 1 now defers colour to `THEME_SPEC.md`
instead of carrying its own two-theme hex table, and `AGENT_CONTRACT.md` no longer claims only two
themes work. `THEME_SPEC.md` owns palettes and theme ids and wins every colour conflict; the live
token layer is `app/globals.css`. Do not re-introduce a hex table in either spec — that is how the
drift started.

## 11. Memory policy

Findings for future agents go in markdown files in this folder. There is no knowledge graph, no
Neo4j, no MCP memory server, and Docker is not part of this workflow. Do not write to, query, or
reference any such system.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
