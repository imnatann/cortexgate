# CortexGate

Pay-as-you-go multi-LLM gateway and pooled inference marketplace, built as a Next.js 16 App Router
site. Every metric, rate, balance, key and trace is a typed fixture in `lib/data.ts` — except the
twelve data routes, which can optionally read Postgres, and the console's write forms (combos, keys,
publisher node state, wallet deposits), which write it. This is a concept interface, not a payment
system: fiat rails are disabled, although the gateway endpoint authenticates API keys by hash and
calls a real upstream when a credential is configured. The console itself is login-gated by
`proxy.ts` and the seeded operator `demo@cortexgate.ai` / `cortexgate-demo`.
The gateway endpoint really streams SSE; see below.

Status: builds green. `npm run typecheck` and `npm run build` both exit 0 and the build renders
25 routes (12 prerendered, 13 dynamic). The app needs nothing on the machine besides Node.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm start          # serve the build
npm run typecheck  # tsc --noEmit
```

Node 20+ required. Nothing else is needed: with no environment file the site runs entirely on the
fixtures. A local Postgres database can back the twelve data routes; see below. `NEXT_PUBLIC_SITE_URL`
optionally overrides the canonical origin used for metadata, sitemap and absolute links; it defaults
to `https://cortexgate.ai`.

## Database (optional)

The site runs with zero setup. With no `DATABASE_URL`, every route renders from the fixtures in
`lib/data.ts`. A Postgres database can hold the whole dataset, and twelve routes read it: `/`,
`/auth`, `/combos`, `/dashboard`, `/keys`, `/logs`, `/models`, `/playground`, `/providers`,
`/publisher`, `/status` and `/wallet`. The other thirteen render without a table: the API route, five
metadata routes, `/_not-found` and six static pages.

What it stores: sixteen tables. `providers` (twelve pools) and `models` (twenty catalog entries) are
the model orderbook. `combos` and `combo_steps` are the fallback chains, one step row per position.
`traces` holds request traces, `ledger_entries` the wallet ledger, `publisher_nodes` the capacity
nodes, `pops` the edge points of presence, `status_regions` the per-region uptime rows,
`policy_rows` the routing policies and `api_keys` the key list. The last three are gateway
configuration: `gateway_providers` (one row per upstream adapter), `gateway_provider_accounts`
(credentials, many per provider), `gateway_provider_models` (per-model serving state and ask) and
`console_users` (the console operators), and `announcements` (the operator announcement feed, read by
the site banner and `/api/v1/announcements` and edited in the Control Tower).
Everything else — scalar aggregates (`balanceUsd`, `publisherKpi`, `statusHeadline`, `dashboardKpi`,
`keysSpendTotal` and friends) and the chart series — stays a typed fixture in `lib/data.ts`, because
none of them is a row in any table. `traceWaterfall` is the one exception worth naming: it describes
a single request by id and is used only when that request is present in `traces`. There is still no
payment rail and no live model call unless a provider credential is configured.

`DATABASE_URL` is the only variable this path needs, and it is read at request time, so the build
needs no secret. The twelve data routes read server-side and are `force-dynamic`, as is the API route;
the other twelve are prerendered.

The console chrome reads the database too: the sidebar balance is the ledger head and the edge chip
is the SGP-01 PoP, both derived in `getConsoleData()` and passed into `ConsoleShell`, so no page can
show a balance that disagrees with `/wallet`.

```bash
npm run db:generate   # drizzle-kit generate: write SQL from lib/db/schema.ts into drizzle/
npm run db:migrate    # drizzle-kit migrate: apply pending migrations (needs DATABASE_URL)
npm run db:seed       # load the fixtures into every table (needs DATABASE_URL)
npm run db:dump       # pg_dump the cluster into backups/cortexgate-<utc>.sql
npm run db:restore -- backups/cortexgate-<utc>.sql   # restore that dump (overwrites rows)
CORTEXGATE_SECRET_OLD=<current> CORTEXGATE_SECRET=<new> npm run db:reseal   # re-seal every credential
```

## Gateway endpoint

`POST /api/v1/chat/completions` is the API write path. It resolves a combo slug or a model id, bills
the request at the resolved price (ask rate when one is set, otherwise the pool rate), records a
`traces` row, and adds the charge to the key's `spend_micros` — all in one transaction.

```bash
curl -N -X POST localhost:3000/api/v1/chat/completions \
  -H "Authorization: Bearer sk-cg-9e21" -H "content-type: application/json" \
  -d '{"model":"combo/coding-pro","stream":true,"messages":[{"role":"user","content":"hi"}]}'
```

With `stream: true` the response is `text/event-stream`, framed exactly as [OI] clients expect:
`data: {…}` lines carrying `chat.completion.chunk` objects, each with one delta. The first chunk
carries `{"role":"assistant","content":""}`; text arrives as `delta.content`, reasoning as
`delta.reasoning_content`, tool calls as `delta.tool_calls`; the last content chunk carries
`finish_reason`. Then a usage frame whose `choices` is `[]` and whose `usage` holds
`prompt_tokens`, `completion_tokens` and `total_tokens`, then `data: [DONE]`. A mid-stream upstream
error is written as an `{ "error": … }` frame followed by `[DONE]`, so the client still terminates.
The response also carries `x-cortexgate-trace-id` and `x-cortexgate-provider`, plus
`x-cortexgate-simulated: true` when no upstream answered.

Without `stream: true` the same events are aggregated into one JSON `chat.completion` body with
`usage`. That holds even when the upstream only streams: the collector drains its SSE stream and
answers once, so a non-streaming caller never needs a second request shape.

### Billing and enforcement

`lib/providers/billing.ts` owns the price. An ask percentage is a discount off the official list
price, so a request billed at ask costs `list × (1 − askPct/100)`; with no ask it bills at the pool
rate the model row carries. A per-model ask on `gateway_provider_models` wins over the provider's
`gateway_providers.ask_pct`, and an out-of-range value falls back to pool rather than making a model
free. The trace records the applied discount in `ask_pct` (`null` when billing at pool), so a charge
can be recomputed from its row.

Three enforcement paths sit between the request and the upstream:

- **Serving gate.** A model whose `serving` flag is false returns 503 `model_disabled` before any
  upstream call and before any trace row exists.
- **Concurrency.** `lib/providers/concurrency.ts` counts in-flight requests per provider in-process
  and refuses with 429 `concurrency_limit` and `retry-after: 1` when the provider is at its
  `maxConcurrent`. It does not queue; the caller retries. The count is per process, not per fleet.
- **Failover.** When a combo's second step names a model that a configured provider serves, a
  primary upstream error triggers exactly one attempt on that fallback. The trace then reads
  `FAILOVER`, names the fallback model, and carries a note with the primary's error. If both fail,
  the pair bills zero and the trace reads `BLOCKED`.

Reasoning tokens are counted into `traces.reasoning_tokens` (estimated from the delivered text,
which itself is not stored).

The request appears at the top of `/logs` and `/dashboard` immediately, and the key's spend moves on
`/keys`. The trace is written in a `finally`, so a client that disconnects mid-stream still leaves
the tokens it was served. That trace reads `200 OK` with a note naming the disconnect, not
`BLOCKED` — the upstream answered, the caller left, and the delivered tokens are still billed.

### Providers

Everything upstream lives in `lib/providers/`. `types.ts` is the contract — one `ProviderAdapter`
per upstream, doing exactly three things: build the request, translate the upstream stream into
`ProviderEvent`s, and parse a whole non-streamed body into the same events. `sse.ts` de-frames and
frames SSE, `gateway.ts` owns the upstream call, translation, billing and trace, and `registry.ts`
lists the providers. Nothing else in the app knows an upstream's URL, headers or SSE vocabulary.

| id | protocol | env prefix | notes |
|---|---|---|---|
| `codebuddy` | `openai` | `CODEBUDDY` | Rejects `stream: false`, so the adapter always streams upstream and aggregates for non-streaming callers; also requires a `system` message and inserts an empty one when absent |
| `codebuddy-cn` | `openai` | `CODEBUDDY_CN` | Separate host, credentials and model pool from the international edition — a region split, not a flag; same upstream rules |
| `deepaicode` | `openai` | `DEEPAICODE` | Sends the credential as a bare `Api-Key` header, not `Authorization: Bearer` |
| `cline` | `openai` | `CLINE` | The hosted `api.cline.bot` endpoint; Cline exposes no local inference API, so this is its cloud service |
| `codex` | `responses` | `CODEX` | Speaks only the Responses API — `wire_api = "chat"` is rejected upstream. Sends `openai-beta`, and `CODEX_ACCOUNT_ID` adds `chatgpt-account-id` when set |
| `claude` | `anthropic` | `CLAUDE` | Messages envelope: `system` is a top-level field and `max_tokens` is required (defaults to 1024 here) |

`GET /api/v1/chat/completions` returns the same list with `configured: true/false`, and `/status`
renders it as a **Gateway upstreams** section: one card per adapter, its protocol, its account count,
and — when it is unreachable — the two env var names it needs. Both read `loadProviderSettings()`
from `lib/providers/settings.ts`, the same loader the gateway uses, so the page, the endpoint and
the gateway cannot disagree about what is reachable.

### Configuring providers

`/providers` is the console page for the six adapters. One tab per upstream, each carrying a
`configured` / `no key` / `no base url` / `disabled` chip, and three panels:

- **Settings** — base URL, enabled, ask percentage (50–99.9) and max concurrency (1–64), saved to the
  adapter's `gateway_providers` row.
- **Accounts** — add one account with a label and credential, or bulk-paste JSON (an array of
  credential strings, an array of `{ credential }` or `{ accessToken }` objects, a single object, or
  `{ "accounts": [...] }`; a credential already stored for that provider is skipped, so a re-paste
  adds only the new ones), and enable, disable or delete a stored account. Each row is a
  `gateway_provider_accounts` row.
- **Models** — one row per `gateway_provider_models` entry with a serving toggle and an ask
  percentage, saved per model, beside the market in/out rates, earnings, requests, tokens and cached
  tokens.

Configuration resolves per request, per provider, in this order: **database row → environment
variables → nothing**. A row with an empty `baseUrl` inherits `<PREFIX>_BASE_URL` rather than meaning
"unset", so adding an account does not require retyping the host, and the first `status = "enabled"`
account's credential beats `<PREFIX>_API_KEY`. The loader also returns a `missing` field (`none`,
`baseUrl`, `credential` or `disabled`) so a chip names what actually blocks a request. Two loaders
exist on purpose: `loadProviderSettings()` is page-safe and hands the UI only masked credentials,
while `resolveConfig(adapter)` is called by the gateway route and returns the real key.

**Credential storage.** Set `CORTEXGATE_SECRET` and every credential is sealed with AES-256-GCM
before it reaches Postgres (`enc:v1:` prefix) and opened server-side only when a request needs it.
Unset, the value is stored in plaintext. The UI always receives a mask — the first six and last four
characters, dots for anything ten characters or shorter — and the real value never leaves the
server. What the secret does not protect: a running process that holds the variable can decrypt
anything it can read. Rotating it needs `CORTEXGATE_SECRET_OLD=<current> CORTEXGATE_SECRET=<new>
npm run db:reseal`, which re-encrypts every account in one transaction. Everything else in the
database — traces, spend, account labels — stays plaintext.

### Adding a provider

A Chat-Completions-shaped upstream needs no new translation code: call `createOpenAiAdapter` from
`lib/providers/openai.ts` with its `id`, `label`, `envPrefix`, `path` and, where they differ, `auth`,
`staticHeaders`, `forceStream` or `requireSystem`. Anything else gets a file in `lib/providers/`
implementing `ProviderAdapter` (`buildRequest`, `parseEvent`, `parseResponse`) — `anthropic.ts` and
`responses.ts` are the two worked examples. Either way, add one entry to `PROVIDERS` in
`lib/providers/registry.ts` and set `<PREFIX>_BASE_URL` and `<PREFIX>_API_KEY`. A
`gateway_providers` row is optional — without one the adapter reads the env pair — but the seed
writes one per adapter so `/providers` can edit it. No route changes.

Selection is explicit header first, then `CORTEXGATE_PROVIDER`, then the single configured provider;
with none of those, the request is answered from the simulated reply. Pinning a known but
unconfigured provider returns 503 `provider_unavailable` rather than silently falling back to a
different upstream than the caller asked for; an unknown id returns 400 listing the known ids.

What it refuses, and why:

| Case | Status | Reason |
|---|---|---|
| No `DATABASE_URL` | 503 | A request that is not recorded as a trace is not a request this build can honour |
| Key missing, or its SHA-256 hash matches no `api_keys.key_hash` | 401 | Keys are verified by hash, never by display prefix |
| Key not scoped to that route | 403 | `allowedRoutes` must contain the slug, the model id, or `All models` |
| `spend + cost` over the cap | 402 | The check is a pre-flight estimate at the resolved ask rate: prompt tokens are estimated at 4 characters each and the output side assumes `max_tokens` (default 1024). The real charge comes from upstream-reported usage, so a request can finish slightly over the cap |
| Unknown model or combo | 404 | |
| Model not serving | 503 | `model_disabled`; no upstream call, no trace |
| Provider at `maxConcurrent` | 429 | `concurrency_limit`, `retry-after: 1`; the limiter is per process and does not queue |
| Pinned provider known but unconfigured | 503 | `provider_unavailable`; the message names the `<PREFIX>_BASE_URL`/`<PREFIX>_API_KEY` pair it would otherwise read |
| Pinned provider id unknown | 400 | The body lists the known ids |

Two limits worth stating plainly. **Streaming is real; the completion text is still simulated when
no provider is configured.** With no base URL and credential from either a database row or the env
pair, no upstream is reachable, so the body is a fixed reply split into word-sized deltas and the
`x-cortexgate-simulated` header says so. **The key check is a hash comparison**, and the operator
surface is behind a session: `Authorization: Bearer <secret>` is SHA-256 hashed and matched against
`api_keys.key_hash`, while `/providers`, `/keys` and the rest redirect to `/auth` without a cookie
and every write action calls `requireSession()` itself.

A failed hop bills zero, which is why a `BLOCKED` trace can sit beside a non-zero attempt count.

### Provisioning (local)

The local database is a project-scoped Postgres 17 cluster: no global service, no Docker, data in
`.pgdata/` (gitignored).

```bash
brew install postgresql@17
initdb -D .pgdata -U cortexgate --auth=trust --encoding=UTF8 --locale=C
npm run db:up                            # pg_ctl start on 127.0.0.1:5433
createdb -h 127.0.0.1 -p 5433 -U cortexgate cortexgate
npm run db:migrate && npm run db:seed
```

`npm run db:down` stops it. `.env` then holds
`DATABASE_URL=postgresql://cortexgate@127.0.0.1:5433/cortexgate`.

A remote Neon database works with the same driver and the same three commands: point
`DATABASE_URL` at the endpoint. `npx neonctl@latest claim create --file .env` provisions a temporary
project without an account, and `npx neonctl@latest claim accept --open` claims it before the
72-hour expiry. The `pg` driver speaks plain TCP, so one code path covers both.

With `DATABASE_URL` unset, `getConsoleData()` in `lib/db/queries.ts` returns the fixtures and reports
`source: "fixtures"`; it is request-cached, so a page and its children share one load, and it loads
all eleven tables. When the variable is set, the same function queries Postgres and maps rows back
to the `Model`, `Provider`, `Combo`, `Trace` and other types the fixtures use; query errors are not
caught, so a configured-but-broken database fails loudly. Four values stopped being fixture
constants: the wallet balance comes from the ledger head (`ledger[0].balanceAfter`), publisher node
counts from the loaded rows, the status pool total from the sum of loaded providers, and the sidebar
balance and edge chip from the same loader. Every money column is `bigint` micro-USD
(`pool_in_micros` and friends), so the int4 ceiling of $2,147 is gone;
`lib/db/map.ts` converts to and from the USD rates the `Model` type exposes. Display-only date and
time columns (`traces.time`, `ledger_entries.date`, `api_keys.last_used`, `api_keys.created_at`)
stay `text`, because `last_used` is a relative string such as "4s ago".

Where `DATABASE_URL` is read from differs per command: Next and `db:seed` load `.env` then
`.env.local` (the latter wins), while `drizzle-kit` (`db:generate`, `db:migrate`) reads `.env` only.
Put the variable in `.env`, or export it in the shell, or `db:migrate` will miss a value that lives
only in `.env.local`. `db:seed` runs as one `db.transaction()` — the deletes and inserts commit
together — so a failed seed leaves the previous rows intact instead of empty tables.

## Stack

| Package | Version | Role |
|---|---|---|
| `next` | 16.4.6 | App Router, static prerender, metadata routes |
| `react`, `react-dom` | 19.3.1 | UI and local state |
| `three` | 0.187.0 | Landing hero only, loaded by dynamic import |
| `drizzle-orm` | 0.45.4 | Typed Postgres queries for the optional console data |
| `pg` | 8.23.1 | Postgres driver, reached only through `lib/db/` (`getDb()` in `queries.ts`) |
| `typescript` | 5.9 (`strict`) | Types |
| `@types/*` | node 24, react 19, three 0.187 | Types |

Styling is CSS Modules over one global token layer in `app/globals.css` (1951 lines) plus
`app/landing.css` for the long-form landing page. There is no Tailwind, no UI kit, no animation
library, no icon package and no chart library: charts and icons are hand-built components.

## Routes

The build renders 33 routes: the 18 sitemap pages plus `/admin` and `/_not-found`, 6 metadata
routes, and 7 API routes.

| Route | Shell | What it is |
|---|---|---|
| `/` | site header/footer | Landing: 3D warp hero, routing console, architecture bento, credits estimator, FAQ |
| `/dashboard` | console | Overview: KPIs, throughput chart, active combos, live trace table. Reads combos, traces and models server-side |
| `/models` | console | Orderbook: search, category filters, sort, list-price toggle, model inspector. Reads the orderbook server-side |
| `/playground` | console | Arena: single, side-by-side and combo modes with simulated streaming |
| `/combos` | console | Studio: editable fallback chain, blended rate, routing and caching policy |
| `/keys` | console | API keys: generate, rotate, revoke, spend caps, rate limits |
| `/providers` | console | Upstream config: one tab per adapter with a settings form, account panel (add, bulk paste, enable/disable/delete) and per-model serving and ask table. Reads the gateway tables and `getConsoleData()` server-side |
| `/logs` | console | Request traces: filters, CSV export, timing waterfall, settlement breakdown. Reads traces, models and pops server-side |
| `/wallet` | console | Credits wallet: amount and rail selection, token yield, deposit simulation, ledger. Reads the ledger server-side |
| `/publisher` | console | Publisher console: earnings, payout settings, capacity nodes. Reads publisher nodes server-side |
| `/api/v1/chat/completions` | API | The write path: resolves a combo or model, bills at the resolved price, records a `traces` row and charges the key's spend in one transaction. Streams SSE when `stream: true`; keys are verified by SHA-256 hash |
| `/api/v1/announcements` | API | Public announcement feed for the site banner: only rows that are active and inside their `starts_at`/`ends_at` window, highest priority first, with an ETag and `must-revalidate` so publishing shows at once |
| `/docs` | site header/footer | Documentation: quickstart, three API surfaces, coding agent setup, live code panel |
| `/status` | site header/footer | Edge topology, 90-day uptime, pool health, zero-retention attestation. Reads providers, pops and regions server-side |
| `/auth` | standalone | Split sign in / sign up against `console_users`, scrypt password hashes, an HMAC session cookie and a `next` redirect. The OAuth buttons say they are unwired |
| `/about` | site header/footer | Product definition, routing mechanics, publisher model, retention stance |
| `/contact` | site header/footer | Support, security disclosure and press addresses |
| `/terms` | site header/footer | Terms for prepaid, per-token billing |
| `/privacy` | site header/footer | Privacy policy and retention windows |
| `/refund-policy` | site header/footer | Refund policy for prepaid credits |
| `/sitemap.xml` | metadata route | `app/sitemap.ts`, 18 entries, priorities and change frequencies |
| `/robots.txt` | metadata route | `app/robots.ts`, allows all, points at the sitemap |
| `/icon.svg` | metadata route | Favicon; `/favicon.ico` is rewritten to it in `next.config.ts` |
| `/opengraph-image` | metadata route | `app/opengraph-image.tsx`, 1200x630 |
| `/twitter-image` | metadata route | `app/twitter-image.tsx`, re-exports the OG image |
| `/_not-found` | standalone | 404 with routes back into the product, deliberately outside the sitemap |

## Structure

```
app/                     one folder per route: page.tsx + co-located *.module.css
  globals.css            the token layer and every global class
  landing.css            landing-page long form
  layout.tsx             fonts, theme bootstrap script, skip link
  not-found.tsx  icon.svg  robots.ts  sitemap.ts  opengraph-image.tsx  twitter-image.tsx
components/
  brand/                 Logo
  site/                  SiteHeader, SiteFooter (public routes)
  console/               ConsoleShell: sidebar, topbar, mobile drawer, collapsible rail
  hero/                  HeroStage wrapper + engine.ts (Three.js, 1821 lines)
  ui/                    Tabs, Toggle, CopyButton, Modal, Drawer, InlineNotice, StatusChip,
                         SpendBar, CodeBlock, SearchDialog, ThemeSwitcher, icons.tsx
  ui/charts/             Sparkline, AreaChart, BarChart
  auth/ dashboard/ models/ playground/ combos/ keys/ logs/ wallet/ publisher/
  providers/             ProvidersManager (tabs), ProviderSettingsPanel, AccountsPanel, ModelTable
  docs/ status/ landing/  feature components per route
lib/
  data.ts                typed fixtures, 1690 lines
  format.ts              usd, compactTokens, ms, pct, shortHash, classNames
  seo.ts                 SITE_URL, SITE_NAME, absoluteUrl, pageMetadata
  themes.ts              the six-theme registry (aurora default)
  crypto.ts              seal/open provider credentials (AES-256-GCM) under CORTEXGATE_SECRET
  providers/             adapters: types, sse, openai, anthropic, responses, registry, gateway;
                         settings.ts resolves config DB-first with env fallback and masks credentials;
                         billing.ts (ask price), concurrency.ts (per-process limiter), oauth.ts (device flow)
  auth.ts                scrypt hashes, session sign/read, credential validation (no next/headers)
  auth-guard.ts          requireSession(): the first line of every console write action
  combos/policy.ts       policy types, defaults and validators shared by the grid and saveCombo
  db/                    schema.ts (fifteen tables), map.ts, queries.ts, keys.ts (hash/verify),
                         reseal.ts (re-encrypt credentials), seed.ts
tests/                   *.test.mts unit suites; integration/*.test.mts need DATABASE_URL
scripts/                 db-dump.sh, db-restore.sh, db-reseal.ts
proxy.ts                 console gate: redirects every console route to /auth without a session
docs/screenshots/        114 themed full-page captures (19 page routes x 6 themes) and their README
drizzle/                 0000_sharp_shockwave.sql … 0009_red_lyja.sql plus meta/
drizzle.config.ts        drizzle-kit config, reads DATABASE_URL
public/
  AGENTS.md              agent brief served at /AGENTS.md
  llms.txt               agent index served at /llms.txt
  deposit-qr.svg
```

## Data

`lib/data.ts` is the single source for every fixture number on the site — and the seed for eleven of
the fifteen Postgres tables: 20 models, 12 providers, 6 combos, 160 request traces, 64 ledger rows,
24 publisher nodes, 12 edge points of presence, 12 status regions, 12 policy rows and 10 API key
rows, plus scalars for balance, 30-day spend, lifetime savings, catalog size and average discount.
The three gateway tables are seeded from `lib/db/seed.ts` itself: six adapter rows, two Codex
accounts and three Codex models. So is `console_users`: one demo operator, `demo@cortexgate.ai` /
`cortexgate-demo`.

Counts that can be derived are derived, so they cannot drift: the pool-node total is the sum of
`providers`, the PoP headline is `POPS.length`, and the key spend total is the sum of the key rows.

Ten traces are hand-authored — one of them is the request `traceWaterfall` describes — and the rest
come from `buildTraceHistory()`: a fixed-seed generator, so the table has volume without the output
changing between server and client renders. The ledger is the same idea in reverse: `buildLedger()`
simulates sixty days forward from the starter grant, topping up whenever the balance would fall
under five dollars, then solves the newest settlement so the head equals `balanceUsd`. Costs derive
from each model's own pool rates, and a `CACHE HIT` bills 90 percent of its input at the cache
discount.
Traces carry four statuses (`200 OK`, `CACHE HIT`, `FAILOVER`, `BLOCKED`); combos are ordered
`PRIMARY` / `FALLBACK 1` / `FALLBACK 2` chains with a blended rate and a sticky cache policy.

Derived values are computed in the page from these fixtures, or from the loaded rows where a route
reads the database, never added as parallel constants. `lib/format.ts` owns display formatting so
units and precision stay identical across routes.

## Design system

Institutional clearinghouse with five curated themes, driven by one semantic token layer in
`app/globals.css` and specified in `THEME_SPEC.md`. Components never carry a raw hex value.

| Theme | Scheme | Character | Accent |
|---|---|---|---|
| Daylight | light (default) | Corporate standard | Cobalt `#1D4ED8` |
| Archival Paper | light | Warm editorial ledger | Vermilion `#C23B22` |
| Graphite | dark | Neutral dark, zero pure black | Precision blue `#3B82F6` |
| Quant Terminal | dark | Trading desk, warm hardware | Signal amber `#E59A1A` |
| Sovereign Pine | dark | Pine and brushed brass | Brass `#CFA861` |

`<html>` carries `data-theme` and `data-scheme`. Selection persists in `localStorage` under
`cortexgate_theme` and is applied by an inline script before first paint, so there is no flash.
`⌘⇧T` (`Ctrl+Shift+T`) cycles all five. The legacy key `cg-theme` is retired.

Inter for UI, JetBrains Mono for every number, id, price and timestamp. Each theme carries one
interactive accent plus four telemetry families (`ok`, `info`, `warn`, `err`), so a status colour can
never be mistaken for a call to action. Corners are square everywhere: the five `--radius-*` tokens
are declared at `0`, so a stray `border-radius: var(--radius-*)` still lands on a hard corner.

Three WCAG AA deviations from the original brief are deliberate and documented in `THEME_SPEC.md`:
adjusted `--ink-muted` per theme, a dark `--accent-ink` on Graphite, and pre-composited translucent
status backgrounds on dark themes. They are the only allowed palette departures.

Dials: ENERGY 2 / RHYTHM 2 / MOTION 2. One cinematic moment (the hero), disciplined product motion
elsewhere, no scroll-reveal effects.

## Hero

`components/hero/HeroStage.tsx` wraps `components/hero/engine.ts`: a 100svh Three.js canvas behind
the landing page running the 20-phase Warp Surge sequence, with act labels, phase name, speed readout
and a segment progress strip. `three` is loaded through a dynamic import so it stays out of the
initial bundle. Any component can trigger the warp with
`window.dispatchEvent(new CustomEvent("cg:warp"))`. The engine honours `prefers-reduced-motion`.

## Accessibility

Skip link, one `h1` per route, landmarks on every page, visible focus rings, WAI-ARIA tabs, switch
semantics on toggles, focus traps in modals and drawers, Escape to close, 44px minimum targets, AA
contrast in all six themes, and a reduced-motion path that pauses the 3D scene and renders
playground responses instantly.

## Security headers

`next.config.ts` sets a Content-Security-Policy (`self` only, `unsafe-inline` for the pre-paint theme
script and Next inline chunks, `frame-ancestors 'none'`), `X-Frame-Options: DENY`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy` denying camera, microphone and geolocation, and
`Cross-Origin-Opener-Policy: same-origin`.

## Simulated behavior

Playground completions and key rotation are local simulations, labelled as such in context. Combos,
key creation/revocation, publisher node pause/resume and wallet deposits write Postgres through
server actions; CodeBuddy sign-in uses its documented device flow. No request leaves the page except
the gateway's upstream call and that sign-in.

## Agent-facing files

Two published files exist for automated visitors, distinct from the internal contract:

| URL | File | Purpose |
|---|---|---|
| `/AGENTS.md` | `public/AGENTS.md` | Short brief for agents reading the live site: themes, tokens, conventions |
| `/llms.txt` | `public/llms.txt` | Page index with canonical URLs and a one-line description per route |

## Documentation

| File | Owns |
|---|---|
| `THEME_SPEC.md` | Palettes, token names, theme registry, switcher. Wins every colour or theme conflict |
| `CONSOLE_SPEC.md` | Shell, layout, radii, type scale, component primitives |
| `AGENT_CONTRACT.md` | Shared imports, prop signatures, data exports, copy and a11y rules |
| `DESIGN.md` | Original brief and dials. Historical context |
| `AGENTS.md` | Operating contract for coding agents: stack, routes, rules, gates, conventions |
| `PROGRESS.md` | Dated build log, verification results, open items |
| `docs/screenshots/` | 114 full-page captures (19 page routes x 6 themes) and an index README |

Theme drift is resolved: `CONSOLE_SPEC.md` section 1 and `AGENT_CONTRACT.md` both defer to
`THEME_SPEC.md` now, which owns palettes and wins every colour conflict. Do not re-introduce a hex
table or a theme count in either spec — that is how the drift started.

## Testing

Three suites, all on the built-in `node:test` runner:

```bash
npm test        # six unit suites, 29 tests: adapters, billing, concurrency, keys, refresh, SSE
npm run test:db # three integration suites, 7 tests, against DATABASE_URL; skipped when unset
npm run test:e2e # the streaming route in-process against a mock upstream, 4 tests
```

`npm test` needs no database: it covers ask-price resolution and cost arithmetic, the in-process
limiter, the adapter translators, SSE framing, key hashing, and token-expiry parsing plus the
refresh call against a stub upstream. `npm run test:db` exercises the real schema through `pg` —
seeded key verification, provider settings and config resolution, the gateway's trace/key-spend
transaction rolling back cleanly, and an expired account being refreshed through `resolveConfig`.
`npm run test:e2e` imports `POST` from the route handler and drives it with a real `Request`: a
local `node:http` server plays the upstream, so key verification, provider resolution, the SSE
translation, the trace row and the key charge all run in one process. All three skip when
`DATABASE_URL` is absent.

## Verification

| Gate | Pass condition | Last result |
|---|---|---|
| `npm run typecheck` | exit 0, no errors | 0 |
| `npm run build` | exit 0, 25 routes (12 static, 13 dynamic) | 0, 25 routes |
| `npm test` | 29 tests pass | 29 |
| `npm run test:db` | 7 tests pass against the local cluster | 7 |
| `npm run test:e2e` | 4 route tests pass | 4 |
| Browser sweep | 5 themes x 17 pages x 4 viewports: no overflow, one `h1`, no leaked radius, no console errors | 340 cells, 0 findings |
| Route smoke | every page and metadata route responds 200, unknown path 404 | pass |

## Not included

No payment processing, no third-party auth provider (sign-in is email and password against
`console_users`), no analytics and no container dependency. Server-side paths
are the optional console read in `lib/db/queries.ts`, the server actions that write combos, keys,
publisher nodes and deposits, and the gateway endpoint's upstream calls in `lib/providers/`. The
retired knowledge-graph stack is not part of this project; see `PROGRESS.md` for that history.
