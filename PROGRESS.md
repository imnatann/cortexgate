# Progress

CortexGate is a concept interface for a pay-as-you-go multi-LLM gateway and pooled inference
marketplace: a Next.js 16 App Router site whose reads come from typed fixtures or an optional
Postgres database. Twelve routes read Postgres — eleven through one loader, `/providers`
additionally through the gateway config loader; five server-action modules and the gateway API
write it; scalar aggregates and chart series remain fixtures in `lib/data.ts`. There is no live
model call unless an upstream credential is configured; the gateway endpoint itself is real and
streams SSE.

Markdown in this directory is the source of truth. `THEME_SPEC.md` is authoritative for tokens,
`CONSOLE_SPEC.md` for the console shell, `README.md` for routes and structure.

Counts in a dated entry describe the build of that day; later entries supersede earlier figures. The
current build renders 25 routes (12 prerendered, 13 dynamic), 18 of them in the sitemap.

## 2026-11-27

### Build

Built from the Stitch prompt pack
`/Users/macbook/Downloads/cortexgate_complete_google_stitch_prompt_pack_landing_full_web_app.md`,
with the 3D hero ported from
`/Users/macbook/Downloads/cortexgate_anti_slop_3d_multi_llm_exchange (1).html`.

Delivered on Next.js 16.4.6 App Router, React 19.3.1, three.js 0.187.0, TypeScript 5.9, CSS
Modules. The production build prerendered 23 routes on that date: 17 sitemap pages, 5 metadata
routes (`sitemap.xml`, `robots.txt`, `icon.svg`, `opengraph-image`, `twitter-image`), and
`/_not-found`. The build renders 25 today — see the 2026-11-28 console-auth entry.

Pages:

- Landing `/`: 3D warp hero, routing console, architecture bento, credits estimator, FAQ.
- Console: `/dashboard`, `/models`, `/playground`, `/combos`, `/keys`, `/logs`, `/wallet`,
  `/publisher`.
- Public: `/auth`, `/docs`, `/status`, `/about`, `/contact`.
- Legal: `/terms`, `/privacy`, `/refund-policy`.
- `/_not-found`: 404 with routes back into the product.

Design system: five themes (daylight, archival, graphite, quant, sovereign) driven by one token
layer in `app/globals.css`. Selection persists under the storage key `cortexgate_theme`
(`cg-theme` retired). Inter for UI, JetBrains Mono for numbers, ids and prices. Zero radius
throughout. WCAG AA deviations are documented in `THEME_SPEC.md`.

Known limits by design at that point: no backend, no payment rail, no live model calls, no test
suite; all interaction was local state.

### Verification

Verified on 2026-11-27:

- `npx tsc --noEmit` exit 0.
- `npm run build` exit 0, every route static.
- Browser sweep of 5 themes x 17 pages x 4 viewports = 340 cells: 0 horizontal overflow, 0
  duplicate `h1`, 0 leaked border-radius, 0 console errors.
- Document column symmetry at 1440px: `/about` 425/425, `/contact` 200/200, `/terms` 289/289.
- Every page overflow-free down to a 390px viewport.
- 85 screenshots written to `/tmp/ship`; not committed.

### Database

Neon Postgres via Drizzle ORM landed first, scoped to exactly one table pair: `providers` and
`models`. Everything else — combos, traces, ledger, keys, publisher nodes, PoPs, status, policy rows —
was still a typed fixture in `lib/data.ts` at that point; the nine remaining tables followed, below.
There is still no auth, no payment rail, no live model call.

Files: `drizzle.config.ts`, `lib/db/schema.ts`, `lib/db/map.ts`, `lib/db/queries.ts`,
`lib/db/seed.ts`, `drizzle/0000_sharp_shockwave.sql` plus `drizzle/meta/`. Dependencies:
`drizzle-orm` 0.45.4 and `@neondatabase/serverless` 1.2.2; dev `drizzle-kit` 0.31.11 and `tsx`
4.23.15. Scripts: `db:generate`, `db:migrate`, `db:seed` (the last runs with
`node --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx`).

Env resolution differs per command, and it matters: Next reads `.env` then `.env.local` (the latter
wins), `db:seed` now loads both in that order, but `drizzle-kit` (`db:generate`, `db:migrate`)
bundles dotenv and reads `.env` only. A `DATABASE_URL` that lives only in `.env.local` is therefore
visible to the app and the seed but not to `db:migrate`; keep it in `.env` or export it in the
shell. The seed writes in one `db.batch()` (a single neon-http transaction), so a failed seed never
leaves the orderbook half-wiped.

`models.provider` deliberately has no foreign key to `providers.id`: the fixture catalog lists
`qwen/qwen-3-max` under provider `qwen`, which has no row in the nine-pool provider table, and the FK
made the seed fail (proven against PGlite).

Money rule: USD-per-1M-token rates are stored as `bigint` micro-USD (`pool_in_micros`,
`pool_out_micros`, `list_in_micros`, `list_out_micros`), never float. `lib/db/map.ts` converts at the
boundary, so the `Model` type keeps USD rates.

Demo mode: with `DATABASE_URL` unset, `getOrderbook()` returns the `MODELS`/`PROVIDERS` fixtures and
reports `source: "fixtures"`, so the site builds and renders with zero setup. With it set, the same
function queries Postgres and maps rows back to the same types; query errors are not caught, so a
configured-but-broken database fails loudly. `/models` is now `export const dynamic = "force-dynamic"`
and reads the orderbook server-side; at that point it was `ƒ (Dynamic)` in the build while the other
22 routes stayed prerendered.

Verified on 2026-11-27: `npm run typecheck` clean; `next build` green with 23 routes and `/models` as
`ƒ (Dynamic)`; the generated DDL and real seed inserts executed against PGlite and every fixture
field round-tripped (`ROUNDTRIP OK`, 10 models / 9 providers, `totalPoolNodes` 14,820).

The remaining nine tables then landed, taking the schema to eleven and the seed to every one of them
in the same single `db.batch()` transaction. New: `combos` and `combo_steps` (the fallback chains;
`combo_steps` carries a composite primary key of `combo_id` + `position` and a foreign key to
`combos.id` with `ON DELETE CASCADE`, so a chain and its steps cannot diverge), `traces`,
`ledger_entries`, `publisher_nodes`, `pops`, `status_regions`, `policy_rows` and `api_keys`. All
twelve money columns are now `bigint` micro-USD; the four pre-existing `models` columns moved off
`integer` because int4 caps at $2,147 and balances exceed it. Display-only date and time columns
(`traces.time`, `ledger_entries.date`, `api_keys.last_used`, `api_keys.created_at`) stay `text`:
`last_used` is a relative string ("4s ago"), so a timestamp would mean inventing a base instant.
Migration `drizzle/0001_dazzling_landau.sql` adds the nine tables plus four `ALTER COLUMN ... SET
DATA TYPE bigint` statements; `0000_sharp_shockwave.sql` is untouched. The tables exist and are
seeded; the console wiring below is what finally reads them.

Verified on 2026-11-27: migrations 0000 and 0001 applied to PGlite, the seed order executed in one
transaction, and all eleven tables round-tripped field-for-field against the fixtures (`ROUNDTRIP
OK`): 9 providers, 10 models, 3 combos, 9 steps, 10 traces, 10 ledger entries, 6 nodes, 6 pops, 6
regions, 5 policies, 4 keys. Twelve money columns, all `bigint`. A deliberately failing transaction
rolled back leaving every row intact.

The console then moved onto that schema. `lib/db/queries.ts` exports `getConsoleData()`, wrapped in
React `cache()` so a page and its children share one load per request; it reads all eleven tables
and returns the same `Model`/`Provider`/`Combo`/`Trace`/`LedgerRow`/`PublisherNode`/`Pop`/
`StatusRegion`/`PolicyRow`/`ApiKeyRow` types the fixtures use, and with `DATABASE_URL` unset it
returns the `lib/data.ts` fixtures verbatim (`source: "fixtures"`). `getOrderbook()` became a thin
wrapper over it, so `/models` is unchanged. Five routes joined it: `/dashboard`, `/logs`, `/wallet`,
`/publisher` and `/status` are now `async` plus `export const dynamic = "force-dynamic"`, read the
loader once, and pass rows into their client components as props; the client components build
`modelById` locally and no longer import those fixtures. Three values stopped being fixture
constants: the wallet balance now comes from the ledger head (`ledger[0].balanceAfter`), publisher
node counts from `nodes.length`, and the status pool total from the sum of loaded providers. What
stays fixture is every scalar aggregate and chart series (`dashboardKpi`, `publisherKpi`,
`statusHeadline`, `edgeBadge`, `traceWaterfall`, `hourlyLabels`, `tokenSeries`, `revenueSeries`,
`latencySeries`, `publisherEarnings`, `savedLifetimeUsd`, `savedLifetimePct`, `spend30dUsd`,
`starterGrantUsd`, `claudeTokensUnlocked`, `catalogModelCount`, `monthlyPlanUsd`), because none of
them is a row in any table, plus every route outside the six (`/`, `/auth`, `/docs`, `/keys`,
`/combos`, `/playground`, the legal pages). Ordering is part of the contract: combos by id, steps by
`(combo_id, position)` and grouped into `Combo.steps`, traces newest-first by `time`, ledger
newest-first by `date`, everything else by primary key.

Verified on 2026-11-27: `npm run typecheck` clean; `next build` exit 0 with 6 dynamic routes
(`/dashboard`, `/logs`, `/models`, `/publisher`, `/status`, `/wallet`) and 17 prerendered; the loader
invariants checked against a seeded PGlite database (combo steps regrouped in
`PRIMARY → FALLBACK 1 → FALLBACK 2` order, step rates survived the micros round trip, traces and
ledger newest-first, ledger head = 48.72, every trace PoP has a matching `pops` row, every pop has a
matching region); `next start` served all six routes 200 in fixture mode with `$48.72`, `14,820`,
`node-anth-sgp-01` and `req_94a2f0c` present; and with a deliberately broken `DATABASE_URL` all six
returned 500 while `/` stayed 200.

### Knowledge graph (retired)

On 2026-11-27 the app architecture was ingested into the local Graphiti graph: 4 episodes, 87
entities, 102 edges in partition `cortexgate`, via `kg.py add --file`. This followed the MCP
`add_memory` path stalling and `add_triplet` failing intermittently with a pydantic `EdgeDuplicate`
error caused by the gateway model spending its token budget on `reasoning_content`. Two manual
defects were repaired by Cypher: a duplicate subject node was merged into `CORTEXGATE`, and manual
edges without episode provenance that duplicated extracted facts were deleted.

The graph phase is retired. The user asked to stop using the knowledge graph and keep everything
in markdown. Actions taken: the `docker compose` stack `cortexgate-kg` was brought down and its
container and network removed, the volumes `cortexgate-kg_neo4j_data` and `cortexgate-kg_neo4j_logs`
were deleted, `cortexgate-embed-api` and Docker Desktop were stopped, and the `cortexgate` MCP
server entry was removed from `/Users/macbook/CORTEXGATE/.omp/mcp.json`. The graph data is gone, so
`docker compose up` in this folder would start an empty database. The app itself keeps running and
needs no container. The shared image `neo4j:5.26-community` was deliberately left in place: the
containers `kg-neo4j` and `shopee-neo4j` from other projects still use it, so removing it would force
a 954 MB re-pull for them. Docker Desktop is stopped; nothing in this repo starts it.

### Docs

`README.md`, `THEME_SPEC.md`, `CONSOLE_SPEC.md`, `DESIGN.md` and `AGENT_CONTRACT.md` describe the
delivered system. Known drift: `CONSOLE_SPEC.md` section 1 still describes two themes and
`cg-theme`; `THEME_SPEC.md` wins.

## 2026-11-28

### Live Neon project

A real Neon project now exists and the console reads it: project `empty-truth-99449687`, branch
`br-snowy-frog-bijhicc6`, region `aws-ap-southeast-1`, created with `neonctl claim create` so no
account was needed. It is **unclaimed** and expires 2026-11-30T20:31:32Z unless claimed with
`npx neonctl@latest claim accept --open`.

`DATABASE_URL` lives in `.env` (gitignored, with a matching `.env.example`). `npm run db:migrate`
applied `0000` and `0001`, `npm run db:seed` loaded all eleven tables, and a direct count against
the endpoint returned 9 providers, 10 models, 3 combos, 9 steps, 10 traces, 10 ledger entries, 6
nodes, 6 pops, 6 regions, 5 policies, 4 keys, with all 12 money columns reported as `bigint`.

End-to-end proof that the routes read the database and not the fixtures: with the app served against
Neon, `providers.name` for `oi` was changed to a probe string, `/status` immediately rendered the
probe four times and `OpenAI` zero times, and stayed that way across a second request; re-seeding
restored `OpenAI` four times. All six server-side routes returned 200 throughout. The probe script
was deleted.

### Local Postgres

The database is now a project-scoped Postgres 17 cluster rather than a remote Neon project:
`brew install postgresql@17`, `initdb -D .pgdata`, listening on `127.0.0.1:5433`, data in
`.pgdata/` (gitignored), started and stopped with `npm run db:up` / `npm run db:down` so nothing is
installed as a login service. `createdb cortexgate`, then `db:migrate` and `db:seed`.

The driver changed from `@neondatabase/serverless` (HTTP) to `pg` (TCP): the HTTP driver cannot
reach a plain Postgres, and `pg` reaches both a local cluster and a remote Neon endpoint, so one
code path covers both and `@neondatabase/serverless` is gone from the dependencies. `db:seed` uses
`db.transaction()` instead of `db.batch()`, because `batch()` is a neon-http API. `drizzle-kit` now
reports `Using 'pg' driver for database querying`.

The temporary Neon project from earlier today (`empty-truth-99449687`) was deleted; it was
unclaimed and would have expired 2026-11-30. `README.md` documents the local flow and keeps Neon as
an alternative.

**Correction to the previous entry.** The claim that `/status` followed a `providers.name` change
was based on `grep -o "[OI]"`, which matched every `O` and `I` character in the page — and then
matched nothing at all once grep decided the HTML was binary. The probe was invalid. Re-run
properly against the local database with a text counter: `providers.name` for `oi` set to
`PROBE-OI` rendered `PROBE-OI` four times and `[OI]` zero times across nine provider cards, and
restoring the row put `[OI]` back four times. The routes do read the database; the earlier evidence
for it did not.

Verification: `npm run typecheck` clean, `next build` exit 0 with 23 routes, all six server-side
routes 200 against the local cluster, `db:up`/`db:down` round-tripped with the data intact (10
models after restart).

### More sample data

Ten traces and ten ledger rows read as a demo, not a statement. The dataset now carries 160 request
traces and 64 ledger rows, both generated deterministically in `lib/data.ts` so server and client
renders stay identical:

- `SAMPLE_TRACES` keeps the ten hand-authored rows verbatim, including `req_94a2f0c`, which
  `traceWaterfall` describes; `buildTraceHistory(150)` appends a fixed-seed tail that continues
  backwards from 14:18:58 and derives cost from each model's own pool rates. `CACHE HIT` bills 90
  percent of input at the cache discount, `BLOCKED` costs zero. Status mix: 112 `200 OK`, 20
  `CACHE HIT`, 17 `FAILOVER`, 11 `BLOCKED`.
- `buildLedger(60, balanceUsd)` simulates sixty days forward from the starter grant, inserts a
  $100 top-up whenever the balance would fall under $5, then solves the newest settlement so the
  head equals `balanceUsd`. The hand-authored ledger rows were replaced by it; the first version of
  the generator went to -\$57 because it deposited only three times, which is why the top-up rule is
  a balance check rather than a calendar.

Checked: head balance exactly 48.72, running balance chain consistent across all 63 rows (no
rounding drift), balances never negative, dates strictly newest-first, 160 unique trace ids, traces
newest-first. `npm run db:seed` loaded 160 traces and 64 ledger entries into the local cluster;
`next build` exit 0 with 23 routes; `/logs` renders 160 rows and `/wallet` 64 with `$48.72` in the
head.

### Full dataset

Every table now carries more than a handful of rows, and the counts that used to be typed twice are
derived instead:

| Table | Rows |
|---|---|
| `models` | 20 |
| `providers` | 12 |
| `combos` / `combo_steps` | 6 / 18 |
| `traces` | 160 |
| `ledger_entries` | 64 |
| `publisher_nodes` | 24 |
| `pops` / `status_regions` | 12 / 12 |
| `policy_rows` | 12 |
| `api_keys` | 10 |

What changed beyond row counts:

- `totalPoolNodes` was the literal 14,820; it is now the sum of `PROVIDERS`, so it reads 16,800 and
  cannot drift from the cards that show it. `keysSpendTotal` likewise sums the key rows (599.27).
  `statusHeadline.operationalPops` is `POPS.length`, so the hero and the uptime grid agree at 12.
- `publisherKpi.activeNodes` and `publisherKpi.totalNodes` were deleted: nothing read them any more
  once the publisher page derived its counts from the loaded rows, and keeping them invited a
  second source of truth.
- `TRACE_ROUTES` derives from `COMBOS`, so a new combo is routable in the log immediately; the trace
  generator now spans all 12 PoPs and all 20 models.
- Six PoPs were added (AMS, SYD, GRU, DXB, BOM, LAX) with matching `status_regions` rows. The status
  map still draws the six flagship regions by hand — it is a drawing with fixed coordinates, not a
  projection of `POPS` — while the uptime grid lists all twelve.
- Three combos were added (`long-context`, `fast-chat`, and `retrieval`, which is paused), each a
  three-step chain with shares summing to 1. Their `avgDiscountPct` values are the traffic-weighted
  saving across their steps, matching the rule the existing three already followed.

Referential checks run once: every trace PoP exists in `POPS`, every trace model in `MODELS`, every
trace route is a real combo slug or `direct`, every node PoP exists, every `combo/*` route named by
an API key exists, node ids are unique, and all 12 PoPs have a region row. `npm run typecheck`
clean, `next build` exit 0 with 23 routes, `db:seed` loaded every table, and `next start` returned
200 for all eight routes with 12 provider cards, 12 uptime rows, 24 publisher nodes and 21 model
rows rendered.

### Every route reads the database

The remaining routes now load through `getConsoleData()`: `/keys`, `/combos`, `/playground`, the
landing page `/`, and `/auth`. Eleven routes are dynamic; the twelve static ones (`/about`,
`/contact`, `/docs`, `/privacy`, `/refund-policy`, `/terms` and the metadata routes) hold no table
data.

What moved into props rather than staying a fixture import:

- `/keys` — `apiKeys`, `policyRows` and `combos`; the key form's route options are built from the
  loaded combos, so a combo added to the database is selectable immediately.
- `/combos` — `combos` and `models`. `blendRates()` used to read the fixture `modelById` from module
  scope; it now takes the map as an argument, which also fixed `ComboList` and `ChainEditor` (both
  still imported the fixture map, so a database with different model ids would have shown fixture
  names and fixture blended rates).
- `/playground` — `combos` and `models`; the two panes seed from the loaded routes instead of two
  hard-coded fixture ids, and a missing model falls into the existing idle state.
- `/` — `models`, `combos`, `providers`, `pops`, `traces` and `policyRows` across seven landing
  components. `edgeBadge` is derived from the SGP-01 PoP, and the hero discount is the max over the
  loaded models.
- `/auth` — the pool-node ticker, from the sum of loaded providers.

`getOrderbook()` was deleted: `/models` was its last caller, and an unused wrapper over
`getConsoleData()` is dead weight. The `Orderbook` interface folded into `ConsoleData`.

Two inconsistencies the wiring exposed, both fixed rather than documented:

- `ConsoleShell` defaulted its sidebar balance to the `balanceUsd` fixture and its edge chip to the
  `edgeBadge` fixture, so every page except `/wallet` showed a hard-coded balance. Both are now
  required props, derived once in `getConsoleData()` (`balance` from the ledger head, `edgeBadge`
  from the SGP-01 pop), and threaded through the three client components that render the shell. The
  `edgeBadge` fixture is gone; a required prop cannot drift the way a default can.
- `TopUpTerminal` computed its yield range from two hard-coded fixture model ids. It now takes
  `models` and uses the cheapest and priciest input rate in the loaded catalog, labelled with those
  models' names.

Verification: `npm run typecheck` clean; `next build` exit 0 with 23 routes, 11 `ƒ (Dynamic)` and 12
prerendered; all 17 sitemap routes returned 200 against the local cluster. (Today's build renders
25: 13 `ƒ`, 12 prerendered, 18 sitemap routes — see the 2026-11-28 console-auth entry.) Rendering
parity checked by diffing the visible text of `/`, `/auth`, `/combos`, `/keys`, `/models` and
`/playground` between `DATABASE_URL` set and unset — byte-identical, which is expected because the
database is seeded from those fixtures. That the pages actually read the database was proved
separately: setting `pops.p99_ms` to 9.9 and raising the ledger head by one dollar made `/keys`
render an edge chip of `9.9` and a sidebar balance of `$49.72` while `/wallet` agreed; re-seeding
restored 3.6 and 48.72.
An empty migrated database was also served: all eleven data routes returned 200 with no `NaN`,
`Infinity` or `[object Object]` in the visible text, each showing its own empty state.

### Gateway endpoint

`POST /api/v1/chat/completions` is the first write path in the app: it resolves a combo slug or a
model id, bills the request, inserts a `traces` row and adds the charge to
`api_keys.spend_micros`. Every console route was read-only before this.

The endpoint refuses rather than fakes. No `DATABASE_URL` returns 503, because a request whose trace
cannot be recorded is not a request this build can honour — it does not fall back to an in-memory
trace. An unknown key returns 401, a key whose `allowedRoutes` omits the route returns 403, a
request that would exceed the cap returns 402, `stream: true` returns 400 with the reason, and an
unknown model returns 404.

**A defect the endpoint exposed.** The first version inserted the trace and returned 200, but the
request never appeared in `/logs`. `traces.time` is a display label (`"14:22:07"`) and the loader
ordered by `desc(time)`, so a trace stamped `04:21:43` sorted *below* every seeded row. A text clock
is not a sort key once records cross midnight, which is exactly what a live endpoint produces.
Fixed by adding `traces.recorded_at timestamptz not null default now()` in migration `0002`: the
loader orders by it, the seed derives it from the label on the fixture base day so seeds stay
deterministic, and the gateway stamps the real instant. `time` remains the display label.

**A test that was lying.** The first no-database check used `env -u DATABASE_URL`, and the endpoint
answered 200. `next start` loads `.env` itself, so the variable was never actually absent. Re-run
with `.env` moved aside: 503 from the gateway, 200 from every page. The earlier fixture-mode parity
checks were weak for the same reason — seeded rows equal the fixtures by construction, so identical
rendered text proves nothing on its own. The probe that edited a row and watched the page change is
the check that actually carries weight.

Verified by curl against the local cluster: 200 on an allowed combo (resolved to
`anthropic/claude-3.7-sonnet`, 142 micros, trace visible on `/logs` and `/dashboard`, key spend
moved 42180000 to 42180142), 200 on a direct model with an `All models` key, 401 without a key, 403
out of scope, 402 over cap, 404 unknown, 400 for `stream` and for empty `messages`, 503 without a
database. Cost arithmetic cross-checked by hand: `(10 x 660000 + 41 x 3300000) / 1e6 = 142`.
`npm run typecheck` clean; `next build` exit 0 with 24 routes.

### Streaming and providers

The gateway now streams. `POST /api/v1/chat/completions` with `stream: true` answers
`text/event-stream`: a role chunk, `delta.content` and `delta.reasoning_content` chunks, `tool_calls`
chunks, a finish chunk, a usage frame with empty `choices`, then `[DONE]`. A non-streaming caller
gets one aggregated `chat.completion` body even when the upstream only streams, because the same
event collector drains the upstream SSE. Billing and the trace write are unchanged, except that a
failed hop now bills zero.

Upstreams moved behind a provider layer in `lib/providers/`: `types.ts` is the `ProviderAdapter`
contract and the `ProviderEvent` union, `sse.ts` de-frames and frames SSE, `openai.ts` is one
factory for every Chat-Completions-shaped upstream, `anthropic.ts` translates the Messages envelope,
`responses.ts` the Responses API, `registry.ts` lists the providers and resolves which one answers,
and `gateway.ts` owns the upstream call, SSE translation, billing and the trace row.

An adapter does exactly three things: build the upstream request, turn one de-framed SSE payload
into `ProviderEvent`s, and turn a whole non-streamed body into the same events. Nothing outside
`lib/providers/` knows an upstream's URL, headers or SSE vocabulary.

Six providers, three protocol families:

- `openai` — `codebuddy`, `codebuddy-cn`, `deepaicode`, `cline`. CodeBuddy rejects `stream: false`
  and requires a `system` message, so its adapter forces streaming and inserts an empty system
  message; the CN edition is a separate host, credential and model pool. DeepAICode sends a bare
  `Api-Key` header. Cline is the hosted `api.cline.bot` service.
- `responses` — `codex`. Codex speaks only the Responses API (`wire_api = "chat"` is rejected
  upstream), so the adapter sends `openai-beta` and optionally `CODEX_ACCOUNT_ID` as
  `chatgpt-account-id`.
- `anthropic` — `claude`. Messages envelope: `system` is top-level, `max_tokens` is required, and
  the stream is typed events rather than repeated chunks.

Selection is `x-cortexgate-provider` → `CORTEXGATE_PROVIDER` → the single configured provider, else
the simulated reply. A pinned but unconfigured provider is a 503 `provider_unavailable`; an unknown
id is a 400. That is deliberate: silently answering from a different upstream would make a routing
bug look like a success.

**The usage-merge bug.** The first streaming run against Anthropic recorded `prompt_tokens: 0` in
the trace. `message_start` reports input tokens once and `message_delta` reports output tokens
cumulatively, so the later event overwrote the earlier count with zeros. Usage events now merge
field-by-field with `max` instead of replacing, which is also why every adapter reports totals, never
deltas. The trace and the usage frame both read the merged totals.

**Failed hops bill zero.** `cost_micros` is `0` and the trace status is `BLOCKED` with the upstream
message in `note` when the provider errors, matching the FAQ rule that you pay for the attempt that
produced a completion. The key's spend moves by zero.

Verified against a local mock upstream speaking all six real protocols: text, reasoning, usage and
`[DONE]` were correct for each adapter, non-stream aggregation through Codex produced one complete
body, and the existing 401/402/403/404/400/503 paths still answer correctly. No real upstream
credential was used.

### Provider configuration surface

The gateway had no UI: `/status` listed the seeded *upstream pools* (Anthropic, Cohere, …), which is
a different concept from the six gateway *adapters*. An operator could only learn what was reachable
by curling the API.

`/status` now carries a **Gateway upstreams** section: one card per adapter with its id, protocol,
and a `configured` / `no key` chip, plus the two env var names it needs when unconfigured. It is
server-rendered from the registry — no client JS, nothing to hydrate — and read `isConfigured()`
(since renamed `isEnvConfigured`), the same function the gateway used to decide whether it could
forward.

`envPrefix` moved onto the `ProviderAdapter` contract rather than being duplicated as a lookup table
in the page: one source of truth for the env var names, which the 503 body and the docs also quote.

Read-only at that point: adapter credentials lived in the environment and were read on every
request, so a form could not write them; making them editable meant a table and a decision about
secret storage, and this build had neither. The next section lands exactly that.

Verified: with no env, `/status` renders "0 of 6 adapters hold credentials" and six `no key` chips;
with `CLINE_*` and `CODEX_*` set, "2 of 6" and exactly those two chips flip to `configured`, matching
`GET /api/v1/chat/completions`. Env var names render without stray whitespace. `npm run typecheck`
clean, `next build` exit 0 with 24 routes.

### Editable provider configuration

The gateway's upstream config is now editable from `/providers` instead of existing only as
environment variables. Three tables carry it, and they are three because the shapes differ:

- `gateway_providers` — one row per adapter, `id` matching the adapter id in
  `lib/providers/registry.ts`: label, protocol, base URL, enabled, ask percentage, max concurrency.
- `gateway_provider_accounts` — the credentials, many per provider, `provider_id` a foreign key with
  `ON DELETE CASCADE`: label, credential, status, plan, usage note, earnings, last checked.
- `gateway_provider_models` — per-model serving and ask, composite primary key `provider_id` +
  `model_id`, same cascade: serving, ask percentage, market in/out micro-USD, earnings, requests,
  tokens, cached tokens.

One table would have meant a credential column repeated on every model row, or a JSON blob no query
could filter by account status. The three have different cardinality (one provider → many accounts,
one provider → many models) and are edited on different panels, so they are three rows of truth, not
one denormalised one. Migration `drizzle/0003_broad_orphan.sql`; the seed writes six adapter rows,
two Codex accounts and three Codex models.

`lib/providers/settings.ts` resolves config per request, per provider: **database row → env vars →
nothing**. An empty `baseUrl` on a row inherits `<PREFIX>_BASE_URL` instead of meaning "unset", so
adding an account does not require retyping the host; the first `status = "enabled"` account's
credential beats `<PREFIX>_API_KEY`. It exposes two loaders: `loadProviderSettings()` for pages,
which masks every credential, and `resolveConfig(adapter)` for the gateway, which returns the real
key. The registry's `isConfigured` became `isEnvConfigured`, because it can only see the
environment; the gateway route and `/status` now ask the loader.

**The bug the `missing` field fixed.** A `configured` boolean could not explain a provider. The
seeded Codex row had two enabled accounts and an empty base URL, so the card and the tab both
rendered "no key" — the chip named the wrong cause, because the accounts were fine and the base URL
was missing. `missing: "none" | "baseUrl" | "credential" | "disabled"` is derived server-side and
`/providers` reads it: Codex shows "no base url" until `CODEX_BASE_URL` or a row value exists.
`/status` keeps its generic `configured` / `no key` pair and the two env var names below it.

Verified in a real browser: set the Codex base URL to a local mock and it saved; added an account by
form; bulk-pasted three entries with one duplicate and exactly two landed; toggled `gpt-5.6-sol`
serving off and its ask to 75, and both survived a reload without a reseed; then called the gateway
pinned to `codex` and the mock received `Authorization: Bearer demo-access-token-1` — the database
credential, not the env one. `npm run typecheck` clean, `next build` exit 0 with 25 routes.

Limitation at that point: credentials were stored in plaintext in Postgres, and the UI only ever
receives a mask. `/providers` has no auth in front of it, so this is a local concept app — do not
paste a real key into it. (Superseded below: credentials are sealed when `CORTEXGATE_SECRET` is set;
the missing console auth still stands.)

### Enforcement and the remaining gaps

The gateway had stored `maxConcurrent` and `askPct` values it never read, a prefix check in place of
authentication, and a combo that billed only its PRIMARY step. This pass made each of those real.

**Three enforcement paths now sit between a request and an upstream.** The per-model `serving` flag
is a gate: a disabled model returns 503 `model_disabled` before any upstream call and before any
trace row. `lib/providers/concurrency.ts` counts in-flight requests per provider in-process and
refuses with 429 `concurrency_limit` plus `retry-after: 1` when the provider is at its
`maxConcurrent`; it does not queue. And a primary upstream error triggers one attempt on the combo's
second step when that step names a model a configured provider serves — not a stored status, an
actual second call.

**Ask billing.** `lib/providers/billing.ts` resolves a price: `list × (1 − askPct/100)` when the
provider or model sets an ask, else the pool rate, with a per-model ask winning over the provider
default and an out-of-range value falling back to pool. `costMicros` prices the upstream-reported
tokens against that price. Migration `0004_jazzy_marvel_boy.sql` added `traces.ask_pct` (the applied
discount, `null` at pool) and `traces.reasoning_tokens` (estimated from delivered reasoning text,
which is not stored); a charge can now be recomputed from its own row. The pre-flight 402 estimate
uses the same resolved price, not the pool rate.

**Failover semantics and the zero-charge rule.** The fallback replaces both the billed model and the
price, so the hop that answers is the hop that bills. The trace then reads `FAILOVER`, names the
fallback model, and carries a note with the primary's failure. If the fallback fails too, the
primary's error stands, the pair bills zero, and the trace reads `BLOCKED`; the key's spend moves by
zero.

**Hashed keys.** `api_keys.key_hash` (SHA-256, unique) replaces the display-prefix match.
`lib/db/keys.ts` owns `hashKey`, `newKeySecret`, `displayPrefix`, `demoSecret` and `verifyKey`;
seeded keys verify through `demoSecret(id)`. `/keys` gained a create form (one-time secret rendered
in an `<output>` from `useActionState`) and a revoke form. A display prefix is now display only.

**Credential sealing.** `lib/crypto.ts` seals provider credentials with AES-256-GCM under a key
derived from `CORTEXGATE_SECRET` and writes them with an `enc:v1:` prefix; reads go through `open()`
on the server. Unset, the value passes through and is stored plaintext, as before. Rotation has no
re-seal path.

**Four write paths stopped being local state.** `app/combos/actions.ts` saves a chain and its steps
in one transaction; `app/keys/actions.ts` creates and revokes keys; `app/publisher/actions.ts`
persists a node's pause state; `app/wallet/actions.ts` records a deposit, serialised under a
`pg_advisory_xact_lock` so two top-ups cannot read the same ledger head and chain from it. A reload
no longer discards them.

**Device flow.** `lib/providers/oauth.ts` implements CodeBuddy's documented browser sign-in:
`POST /v2/plugin/auth/state?platform=VSCode` for a state and auth URL, then polling
`/v2/plugin/auth/token?state=…` for the credential. `/providers` exposes it as `startConnect` and
`finishConnect`; the state expires after ten minutes. The returned refresh token and expiry are
stored on the account (`refresh_token`, `expires_at`), and `resolveCredential` in
`lib/providers/settings.ts` refreshes an account within 60s of its expiry before the request is
sent — once per request, no lock, so two concurrent requests may both refresh and both receive a
valid token. A refresh that fails marks the account `invalid` with `last_checked = "refresh failed"`
and still returns the stale credential, so the caller sees the upstream's own 401 rather than an
empty key.

**Backups.** `scripts/db-dump.sh` writes `backups/cortexgate-<utc>.sql` with `pg_dump --no-owner
--no-privileges --clean --if-exists`; `scripts/db-restore.sh` replays a named dump through `psql
-v ON_ERROR_STOP=1` and warns that it overwrites rows. `npm run db:dump` / `npm run db:restore --
<file>`.

**Tests.** `tests/` holds six unit suites on `node:test` — adapters, billing, concurrency, keys,
refresh, SSE, 29 tests — run by `npm test` with no database. Three integration suites (7 tests) run
against `DATABASE_URL` via `npm run test:db` and skip when it is unset: seeded key verification and
provider config, the gateway's trace/key-spend transaction rolling back cleanly, and an expired
account refreshed through `resolveConfig` (including the failed-refresh path). `npm run test:e2e`
runs the streaming route in-process — it imports `POST` from the route handler and points the
seeded `cline` provider at a `node:http` mock, asserting the SSE frame sequence, the usage frame,
`cost_micros = 129` at ask 80%, the key's spend delta, the `Bearer` credential taken from the sealed
row, and the 401/404 paths. It restores the `cline` row and deletes its fixtures afterwards.

**Screenshots.** `docs/screenshots/` holds 85 committed full-page captures (17 routes × 5
themes) and a README indexing them, replacing the earlier `/tmp/ship` set that was never kept. The set
was regenerated at 95 on 2026-11-28 — see that entry.

Verified live against the local cluster and a mock upstream: 429 on saturation (two concurrent, the
third rejected), the serving gate returning 503 with no trace row, failover to `openai/gpt-5` at ask
80% with `FAILOVER` in the trace, ask billing `ask=70 micros=194`, tool calls at `index: 0` and
`index: 1`, reasoning `4` tokens recorded, a deposit chaining `48.72 + 25.00 = 73.72`, a node toggle
persisting `active=false`, and a combo saving step 0 to `meta/llama-4-scout` with exactly three
steps. `npm test` 29 passing, `npm run test:db` 7 passing, `npm run test:e2e` 4 passing.

### Streaming route tests and token refresh

Two gaps closed together, because the refresh path is only observable through a request that
reaches the upstream.

Migration `drizzle/0007_tiresome_elektra.sql` adds two nullable columns to
`gateway_provider_accounts`: `refresh_token` and `expires_at`. Existing rows need no backfill —
`null` means "pasted credential, never refreshes", which is the correct reading for every row the
seed and the paste form create. `finishConnect` now stores both from the device flow;
`addAccount` and `bulkAddAccounts` write `null` for both.

`expiryFrom` in `lib/providers/oauth.ts` reads an expiry off an auth body without HTTP: `expiresAt`
below `1e11` is seconds and at or above is milliseconds, `expiresIn` is a relative lifetime, and a
body carrying neither yields `null`. `refreshAccessToken` posts `X-Refresh-Token` and
`X-Auth-Refresh-Source: plugin` to `/v2/plugin/auth/token/refresh` and keeps a rotated refresh
token. `resolveCredential` in `lib/providers/settings.ts` refreshes an enabled account whose
`expires_at` is within 60 seconds of now, persists the new credential and expiry, and on failure
marks the account `invalid` while returning the stale credential.

`npm run test:e2e` drives `POST` from `app/api/v1/chat/completions/route.ts` in-process against a
`node:http` mock: the frame sequence (`role` opener, text deltas, `finish_reason`, the empty-`choices`
usage frame, `[DONE]`), `cost_micros = 129` from 10 in / 41 out at ask 80% on list 3/15, the key's
spend delta, `Bearer e2e-cline-token` from the sealed row rather than an env var, and the 401/404
paths. It redirects the seeded `cline` row at the mock and restores every column afterwards.

**Verified.** `npm run typecheck` clean, `npm run build` exit 0 with 25 routes, `npm test` 29
passing, `npm run test:db` 7 passing, `npm run test:e2e` 4 passing. `/providers` checked in a real
browser: the accounts table gained the `Expires` header, both seeded rows read `no expiry`, and a
throwaway account with a past `expires_at` rendered `2026-11-28 05:10` before being deleted. The
database was inspected after every suite ran — 2 seeded accounts, 10 keys, 160 traces, and both
`cline` and `deepaicode` back at `base_url = ''`, `ask_pct = 88`, so no fixture survived a run.

One `test:db` run failed before the fixture guards went in; 29 later runs were clean and the cause
was never reproduced. Both suites now delete their fixture ids in `before`, and the E2E restore
refuses to re-adopt a `127.0.0.1` base URL left behind by a crashed run, so the failure cannot
carry into the next run either way.

## 2026-11-28 — screenshots regenerated for 19 page routes

The committed set was stale: 85 captures of the 17 page routes the build rendered before `/providers`
existed, and all of them from before the console was login-gated. It now holds 95 — 19 page routes
across the same five themes — so `/providers` and `/_not-found` are covered and the console pages show
their real forms rather than an auth redirect.

Nineteen is every route the build renders as HTML (the 18 sitemap pages plus `/_not-found`). The six
non-page routes are not captured and cannot be: `/api/v1/chat/completions` and the five metadata
routes (`sitemap.xml`, `robots.txt`, `icon.svg`, `opengraph-image`, `twitter-image`).

Captured from `npm start` on the production build at 1440x900, signed in as the demo operator, with
`cortexgate_theme` seeded through an init script before each navigation so the page paints its theme
on the first frame instead of after hydration. Verified: 95 files, all 1440x900, 95 distinct hashes,
and the sampled page background matches each theme's canvas (daylight `#F6F7F9`, archival `#F3EFE6`,
graphite `#0D0F12`, quant `#100F0D`, sovereign `#0B1210`).

Two capture paths were wrong before this and are worth recording. `page.screenshot({ path })` inside
`tab.run` wrote files but captured the previous navigation's frame — the dashboard capture showed the
landing page — so the captures are taken through the tab's own screenshot helper and copied to disk.
And a fixed sleep after `goto` is not enough on a dynamic route; waiting for `h1` is.

## 2026-11-28 — combo policy, secret re-seal, console auth

The three open items below are closed; the list keeps only what is still true.

**Combo policy is persisted.** `combos` gained `sticky_cache`, `reasoning`, `price_ceiling_micros`
and `hedge_ms` (`drizzle/0008_elite_umar.sql`, defaults backfill existing rows), so `CombosStudio`
no longer keeps the policy in a `savedPolicies` map: the policy rides on the combo, the four hidden
fields post with the chain, and `saveCombo` validates through `lib/combos/policy.ts` — the same
`priceError`/`hedgeError` the grid renders. Live: set sticky off, ceiling `2.50`, hedge `1200`, Save,
reload → `f | medium | 2500000 | 1200` in Postgres and a clean dirty marker. `db:seed` restores
`t | medium | 1000000 | 900`.

**The secret can be rotated.** `seal`/`open` take an optional passphrase (default still
`CORTEXGATE_SECRET`, so every caller is unchanged), and `npm run db:reseal` re-encrypts every account
from `CORTEXGATE_SECRET_OLD` to `CORTEXGATE_SECRET` in one transaction. A wrong old secret aborts and
writes nothing; a row stored before sealing existed is sealed on the same pass and counted as
plaintext. Verified by `tests/integration/reseal.test.mts` and by a real rotation: the CLI reported
`resealed 2 credentials across 2 accounts (2 were plaintext)`, `/providers` rendered after a restart
with only the new secret, and the seed restored the original rows.

**The console is login-gated.** `console_users` (`drizzle/0009_red_lyja.sql`) holds scrypt hashes;
`lib/auth.ts` signs an HMAC session cookie and is free of `next/headers` so `proxy.ts` can import it;
`app/auth/actions.ts` is the only writer of the cookie, with `redirect` outside every `try`. The proxy
matches the nine console routes — not `/`, `/auth`, `/docs`, `/status`, the legal pages or the gateway
route. Every write action in `app/{combos,keys,providers,publisher,wallet}/actions.ts` also starts
with `await requireSession()`, so the guard does not rest on the matcher. Live: all nine routes
answered `307 → /auth?next=…`, `/` and `/status` `200`, the gateway `401` without a key; signing in as
`demo@cortexgate.ai` / `cortexgate-demo` landed on `next`, a wrong password stayed on `/auth` with
`No account matches that email and password.`, sign-up created a real row, and Sign out returned the
gate.

Checks: `npm run typecheck` clean, `npm run build` 25 routes plus `ƒ Proxy (Middleware)`,
`npm test` 40, `npm run test:db` 10, `npm run test:e2e` 4.

## 2026-11-28 — aurora theme merged from the design branch

`cortexgate-aurora-nextjs.zip` arrived as a parallel design pass: the same tree with a sixth theme
(`aurora`, "Aurora Paper"), a canvas warp banner in the site footer, a richer rate estimator, and a
coral-to-sky mesh behind the landing hero. Its `AuthForm` was still the demo one, so it predates the
console work above; the two changesets are independent, not versions of each other.

Taken from the zip: `lib/themes.ts`, `app/globals.css`, `app/landing.css`, `app/layout.tsx`,
`components/hero/hero.module.css`, `components/landing/RateEstimator.tsx`,
`components/site/SiteFooter.tsx`, and the new `components/site/WarpFooterBanner.tsx`. Everything
else kept this branch's version. `aurora` is the new default.

Three corrections to what the zip shipped:

- `layout.tsx` hardcoded the id `"aurora"` in three places — the bootstrap script, the `<html>`
  attribute, and `DEFAULT_THEME`. All three now read `DEFAULT_THEME`, so they cannot disagree.
- aurora's `--accent-text` was `#E06B38`, which measures 3.32:1 on `--bg-surface` — under AA for the
  body-size text that token paints (nav current page, inline links, eyebrow labels). It is `#B84A1E`
  (5.20:1 surface / 4.81:1 recessed, same coral hue), now the fourth documented WCAG deviation.
- The session cookie set `secure` from `NODE_ENV`, so a production build served over plain http on
  localhost issued a Secure cookie the browser never sent back: every console page bounced to
  `/auth`.
  Found while capturing screenshots. `secure` now follows `x-forwarded-proto` and the host, so it is
  true behind TLS and false on localhost.

Screenshots are recaptured at 114 (19 page routes × 6 themes), all 1440x900, 114 distinct hashes.
`THEME_SPEC.md` gained the aurora palette block and the fourth deviation; `CONSOLE_SPEC.md` and
`AGENT_CONTRACT.md` lost their stale five-theme and "Daylight and Graphite" claims.

Two capture bugs cost a pass each and are worth not repeating: an init script that set the theme
also outlived the session, so the console captures were all auth redirects; and `page.screenshot`
inside `tab.run` writes the *previous* navigation's frame. The working pattern sets the theme
attribute per page and screenshots through the tab helper.

Checks: `npm run typecheck` clean, `npm run build` 25 routes plus `ƒ Proxy (Middleware)`,
`npm test` 40, `npm run test:db` 10, `npm run test:e2e` 4. Live: `/` `/status` `/docs` `/auth`
`200`, `/dashboard` and `/providers` `307 → /auth`, served HTML carries `data-theme="aurora"`.

## Open items

- No real upstream credentials were ever used. All six adapters were proven against a mock that
  speaks the documented protocols, so an upstream that has drifted from its documentation is
  unverified.
- The concurrency limiter counts inside one process only: N replicas each admit up to
  `maxConcurrent`.
- `askPct` and `maxConcurrent` are enforced per provider, but the limiter does not queue; a
  saturated provider is a 429 with `retry-after: 1`.
- Fiat rails are disabled. The deposit form records a ledger entry; it charges nothing.
- The local cluster lives in `.pgdata/` and is unbacked unless `npm run db:dump` is run; losing that
  directory means re-running `db:migrate && db:seed`.
- Token refresh is CodeBuddy-shaped only (`X-Refresh-Token` + `X-Auth-Refresh-Source`). A second
  upstream with a different refresh protocol needs a per-protocol branch in `resolveCredential`.


## 2026-11-28 · Aurora Paper Full-Site Redesign (All 18 Routes + 404)

- **Design system & tokens (`app/globals.css`)**: Replaced the zero-radius Institutional Clearinghouse defaults with Aurora Paper (`#FDFDFB` canvas, `#FFFFFF` card, `#F7F6F3` recessed, `#FAF9F6` sidebar, `#FCFCFA` code surface, dashed borders `--border-dashed`, `--accent-blue` `#1B6BFF`, `--accent-coral` `#E06B38`, and soft radii `12px`/`8px`/`6px`/`5px`/`9999px`) while preserving all 6 semantic themes (`aurora`, `daylight`, `archival`, `graphite`, `quant`, `sovereign`).
- **Atmospheric primitives & branding**: Added interactive `SilkCanvas`, updated `Logo` and added `ProviderIcon` SVGs across shells and tables, updated `SiteHeader`, `SiteFooter`, `ConsoleShell`, and the 620-beam `WarpFooterBanner` on `/`.
- **Routes updated**: Redesigned `/` (`RateEstimator`, `Orderbook`, `FaqAccordion`, Fiber-Optic Smart Routing Diagram), `/auth` (with real Postgres session actions preserved), `/about`, `/contact` (interactive `ContactForm`), `/docs`, `/status`, `/dashboard`, `/combos` (interactive 3-pane workspace + `PacketFlowSim` Chaos Simulator canvas + `.silk-aurora-card` Live Unit Economics), `/models`, `/playground`, `/keys`, `/logs`, `/providers` (added overview tiles grid with icons + fixed tab wrapping), `/wallet`, `/publisher`, `/terms`, `/privacy` (fixed `cortexgate_theme` storage key name), `/refund-policy`, and `/_not-found`.
- **Verification**: Verified `npm run typecheck`, `npm test` (`40/40` passing), `npm run build` (`25` routes compiled), and headless Chromium inspection at `1440x900` and `390x844` (including `aurora` and `graphite` themes, signup -> `/dashboard` session flow, Chaos Simulator fault injection, Rate Estimator slider, FAQ accordion, Search Cmd+K/Esc, and `/logs` + `/providers` overflow fixes).

### 2026-11-28 · Layout & Color Cleanup (`/combos`, `/keys`, `/providers`, Global Inputs)
- **Crisp form surfaces & Cobalt Blue accents (`app/globals.css`, `components/ui/SpendBar.tsx`)**: Switched light-theme `.input`/`.select` fills from taupe `#F7F6F3` to crisp `--bg-surface` (`#FFFFFF`) with `--accent-blue` (`#1B6BFF`) focus rings, replaced the multi-gradient `select` chevron with a single SVG caret, and updated `SpendBar` baseline fill from black to `--accent-blue` (`#1B6BFF`).
- **`/combos` balanced workbench (`CombosStudio.tsx`, `ComboList.tsx`, `ChainEditor.tsx`, `PolicyGrid.tsx`, `combos.module.css`)**: Replaced the tall 280px left list sidebar (which left empty space below the fold) with a full-width symmetrical 3x2 Saved Combos bar across the top and a balanced 2-column workbench underneath (`Ordered fallback chain` + `Routing policies` on left, `PacketFlowSim` + `Live Unit Economics` + `Drop-in usage` on right).
- **`/keys` compact inline create bar (`KeysManager.tsx`, `keys.module.css`)**: Replaced the stacked full-width create form and tall `multiple` select with a single 4-column horizontal row (`Key name`, `Allowed routes` `<select>`, `Hard cap (USD)`, `Create key`), soft-blue `combo/*` route pills, and reduced table minimum width (`780px`).
- **`/providers` unified selector & distinct icons (`ProvidersManager.tsx`, `AccountsPanel.tsx`, `ProviderIcon.tsx`, `providers.module.css`)**: Removed the redundant second provider tab strip beneath the 3x2 card grid (the grid itself is now `role="tablist"`), softened `Env fallback` pills from warning yellow to info blue, aligned the CodeBuddy OAuth sign-in bar, and gave CodeBuddy, CodeBuddy CN, DeepAICode, Cline, Codex, and Claude distinct brand SVGs.

### 2026-11-28 · Pagination, Caching, First-Party Cookies & Web Production Features
- **Client table pagination (`lib/pagination.ts`, `components/ui/Pagination.tsx`)**: Added accessible `Pagination` controls (range summary, rows-per-page selector, prev/next + windowed page numbers, auto-reset to page 1 on filter/search/tab changes) across `/models` (`OrderbookTable`), `/logs` (`TraceInspector`), `/wallet` (`WalletView`), `/publisher` (`NodeTable`), and `/keys` (`KeysManager`).
- **Application & HTTP caching (`lib/db/queries.ts`, `app/api/v1/models/route.ts`, `next.config.ts`)**: Added tagged `unstable_cache` (`console-data`, 60s revalidation, with automatic fallback outside Next runtime) and `invalidateConsoleCache()` across all mutating actions (`combos`, `keys`, `wallet`, `publisher`, `providers`) and `gateway.ts` `settle()`. Added public OpenAI-compatible `GET /api/v1/models` with `Cache-Control: public, max-age=30, s-maxage=300, stale-while-revalidate=600`, SHA-256 `ETag`, and `304 Not Modified` handling, plus `Strict-Transport-Security`, `X-DNS-Prefetch-Control`, and static/OG asset `Cache-Control` headers in `next.config.ts`.
- **First-party cookies & consent UI (`lib/cookies.ts`, `components/site/CookieConsent.tsx`, `CookieSettingsButton.tsx`)**: Added first-party preference cookies (`cortexgate_theme`, `cg_sidebar`, `cg_range`) gated by `cg_consent`, a pre-paint cookie-first theme bootstrap in `app/layout.tsx`, a collapsible cookie preference banner + `"Cookie settings"` footer trigger, and documented the full cookie inventory in `/privacy#cookies`.
- **Web essentials (`app/api/health/route.ts`, `app/manifest.ts`, `app/error.tsx`, `app/loading.tsx`, `components/site/BackToTop.tsx`, `components/ui/ToastProvider.tsx`)**: Added live database health endpoint (`GET /api/health` with `Cache-Control: no-store`), Web App Manifest (`/manifest.webmanifest`), global error boundary and route loading bar, scroll-to-top button, and toast notifications wired into `CopyButton` and `CookieConsent`.
- **Verification**: `npm run typecheck` clean, `npm test` `44/44` passing (including `tests/web-features.test.mts`), `npm run build` compiled `28` routes (`13` static prerendered, `15` dynamic + proxy middleware).
- **Combos timeline & `<select>` caret fix (`ChainEditor.tsx`, `app/combos/combos.module.css`, `app/globals.css`)**: Replaced the overhanging `.chain::before` and offset `.step::before` with per-step track segments (`trackIn`/`trackOut`) centered at 0.0px against step nodes and terminating cleanly at the final step (moving `+ Add fallback model` outside `<ol>`), realigned `.connectorTag` flush with step cards via dashed horizontal stubs (`connector::after`), and removed conflicting `appearance: none` rules on `<select>` so every browser renders exactly one aligned dropdown caret.
- **Custom SelectMenu & Multi-Page UI Overhaul (`/combos`, `/playground`, `/providers`, `/status`, `SiteFooter`)**:
  - Built accessible keyboard-navigable portal dropdown [`SelectMenu.tsx`](components/ui/SelectMenu.tsx) (`ProviderIcon`, option hints/price badges, single aligned chevron, hidden form input compatibility) replacing all native `<select>` controls across `/combos`, `/playground`, `/keys`, `/models`, `/logs`, `/contact`, `Pagination`, `PlaygroundConsole`, and `ConsoleShell`.
  - Upgraded [`PacketFlowSim.tsx`](components/combos/PacketFlowSim.tsx) with a coordinate grid, ambient destination glow, multi-step bezier fiber lanes with arrowheads, and luminous comet-trail optical packet animations.
  - Polished [`ConsoleShell.tsx`](components/console/ConsoleShell.tsx) topbar alignment (`32px` uniform controls, non-wrapping search bar) and restructured [`ProviderSettingsPanel.tsx`](components/providers/ProviderSettingsPanel.tsx) into a baseline-aligned 3-column grid + dashed footer toggle/save bar.
  - Fixed `/playground` split-pane default model initialization (eliminating `"No model selected"`), added color-accented pane cards (`ArenaPane.tsx`) with rich idle spec previews + winner tags, and redesigned the prompt composer with quick preset chips, live projected cost, and semantic guardrail badges.
  - Replaced static `/status` SVGs with interactive animated [`EdgeWorldMap.tsx`](components/status/EdgeWorldMap.tsx) (true continental geography, Aurora gradients, animated photon mesh links, PoP telemetry HUD) and interactive [`ZeroRetentionFlow.tsx`](components/status/ZeroRetentionFlow.tsx), plus increased `.cg-footer` top separation (`margin-top: clamp(48px, 6vw, 76px)`).

### 2026-11-29 · `/status` Edge Status & Zero-Retention Attestation Blueprint Overhaul
- **Self-contained Natural Earth 110m vector atlas ([`lib/worldAtlas.ts`](lib/worldAtlas.ts), [`lib/statusMetadata.ts`](lib/statusMetadata.ts))**: Pre-decoded Natural Earth `land-110m` and `countries-110m` TopoJSON boundaries + graticule paths and added `geoNaturalEarth1` projection + spherical great-circle interpolation helpers with zero runtime external fetches under CSP.
- **Hero operational banner & Whitepaper modal ([`StatusHero.tsx`](components/status/StatusHero.tsx), [`StatusDashboard.tsx`](components/status/StatusDashboard.tsx))**: Built luminous Aurora hero banner backed by [`SilkCanvas.tsx`](components/ui/SilkCanvas.tsx), live verification timer pill, interactive `"Run Live Probe"` feedback with toast notifications, `"Attestation Proof"` whitepaper [`Modal.tsx`](components/ui/Modal.tsx) trigger, and 4 glass KPI telemetry cards.
- **Interactive Natural Earth map & Paper/NOC Dark toggle ([`EdgeWorldMap.tsx`](components/status/EdgeWorldMap.tsx))**: Paired Natural Earth continental/country SVG silhouettes with a 60fps canvas layer drawing geodesic great-circle arcs, moving luminous data packets, RTT micro badges, and expanding radar wave rings, complete with **Paper Map / NOC Dark** switch, **Auto-Cycle** toggle, hover tooltip, 6-card Telemetry HUD with clickable peer links, and 12-PoP quick selector strip.
- **Synced 90-day uptime grid, upstream pool filter/sorter & adapter `.env` cards ([`UptimeGrid.tsx`](components/status/UptimeGrid.tsx), [`UpstreamPoolSection.tsx`](components/status/UpstreamPoolSection.tsx), [`AdaptersSection.tsx`](components/status/AdaptersSection.tsx), [`ProviderIcon.tsx`](components/brand/ProviderIcon.tsx))**: Upgraded `UptimeGrid` into regional-filterable 90-day PoP SLA cards with a live day-level SLA inspector bar and clickable PoP badges synced to the topology map; added status filter tabs and [`SelectMenu.tsx`](components/ui/SelectMenu.tsx) sorting + missing brand SVG icons (`nvidia`, `groq`, `together`, `cohere`, `perplexity`) to upstream pool cards; upgraded runtime adapter cards with `.env` snippet previews and one-click `"Copy .env template"`.
- **Volatile RAM hex buffer wipe simulation & SHA-256 Silk Attestation ([`ZeroRetentionFlow.tsx`](components/status/ZeroRetentionFlow.tsx), [`AttestationComplianceSection.tsx`](components/status/AttestationComplianceSection.tsx))**: Added 4-stage interactive pipeline cards paired with a live `0x7FF9A4` 32-cell volatile RAM hex visualizer (`Simulate Zero-Retention Request` cycle filling active bytes and deterministic `0x00` scrubbing) alongside the silk-backed SHA-256 attestation card (live 60s countdown + hash copy + modal trigger) and Compliance Posture targets grid.

### 2026-11-29 · System Design Architecture Hardening (`system-design-architect` 10-Step Upgrade)
- **Schema indexes, coordination tables & migration `drizzle/0010_clever_hercules.sql` ([`lib/db/schema.ts`](lib/db/schema.ts))**: Added B-Tree indexes (`traces_recorded_at_idx`, `traces_status_recorded_idx`, `traces_pop_recorded_idx`, `ledger_entries_recorded_at_idx`, `gateway_accounts_provider_status_idx`), unique deposit key (`ledger_entries_idempotency_idx`), atomic quota column `api_keys.reserved_micros`, and tables `provider_slots`, `rate_limits`, `idempotency_records`, and `background_jobs`; applied migration cleanly to Postgres 17.
- **Cache-aside, bounded console queries, Read Replica & keyset pagination ([`lib/cache.ts`](lib/cache.ts), [`lib/db/queries.ts`](lib/db/queries.ts), [`app/api/v1/traces/route.ts`](app/api/v1/traces/route.ts))**: Added bounded LRU `TtlCache` with single-flight coalescing (`keyLookupCache`, `catalogCache`, `providerCache`), expanded `pg` pool (`max: 16`) plus optional `DATABASE_REPLICA_URL` (`getReadDb()`), bounded SSR queries (`LIMIT 200` on `traces` and `ledger_entries`), stopped gateway `settle()` from thrashing full console cache on every completion, and exposed keyset cursor pagination via `queryTracesCursor()` + `GET /api/v1/traces`.
- **Non-blocking auth & distributed rate limiting ([`lib/auth.ts`](lib/auth.ts), [`app/auth/actions.ts`](app/auth/actions.ts), [`lib/rate-limit.ts`](lib/rate-limit.ts))**: Added async `hashPasswordAsync` / `verifyPasswordAsync` (`crypto.scrypt`) and IP Token Bucket brute-force protection to `signIn`/`signUp`, plus IP and API-key Token Bucket rate limiting (`429` + `Retry-After`) in `POST /api/v1/chat/completions`.
- **Distributed concurrency, atomic budget reservation & single-flight OAuth refresh ([`lib/providers/concurrency.ts`](lib/providers/concurrency.ts), [`lib/db/keys.ts`](lib/db/keys.ts), [`lib/providers/settings.ts`](lib/providers/settings.ts))**: Added TTL-leased distributed slots (`acquireDistributed` via `provider_slots`), atomic `reserveQuota` / `releaseQuotaReservation` eliminating parallel cap overshoot, single-flight + Postgres advisory lock around OAuth token refresh, and 8s HTTP timeouts in [`lib/providers/oauth.ts`](lib/providers/oauth.ts).
- **Gateway resilience, transactional outbox queue & idempotency ([`lib/circuit-breaker.ts`](lib/circuit-breaker.ts), [`lib/providers/gateway.ts`](lib/providers/gateway.ts), [`lib/queue.ts`](lib/queue.ts), [`lib/providers/workers.ts`](lib/providers/workers.ts), [`lib/idempotency.ts`](lib/idempotency.ts), [`app/wallet/actions.ts`](app/wallet/actions.ts), [`components/wallet/TopUpTerminal.tsx`](components/wallet/TopUpTerminal.tsx))**: Implemented per-provider `CLOSED`/`OPEN`/`HALF_OPEN` circuit breakers, upstream `AbortSignal.timeout` + `ReadableStream.cancel()` abort propagation, full multi-step combo failover + speculative `hedgeMs` timer + `priceCeilingMicros` enforcement, transactional outbox queue (`FOR UPDATE SKIP LOCKED` + exponential jitter backoff + DLQ) for provider rollups, `Idempotency-Key` replay/conflict handling (`409`) on non-streaming completions, and unique idempotency protection on `recordDeposit`.
- **Golden Signals observability & health probes ([`lib/observability.ts`](lib/observability.ts), [`app/api/metrics/route.ts`](app/api/metrics/route.ts), [`app/api/health/route.ts`](app/api/health/route.ts))**: Added sliding-window P50/P95/P99 latency metrics, traffic/error/saturation counters, zero-retention JSON structured logging, Prometheus + JSON metrics endpoint (`GET /api/metrics`), and expanded `GET /api/health` with primary/replica connectivity, pool usage, queue/DLQ depth, and circuit states.
- **Verification**: `npm run typecheck` exit 0, `npm test` (`49/49`), `npm run test:db` (`17/17`), `npm run test:e2e` (`9/9`).
- **UI polish on `/logs` & `/wallet` (`TraceFilters.tsx`, `logs.module.css`, `TopUpTerminal.tsx`, `wallet.module.css`, `app/wallet/actions.ts`)**: Upgraded `/logs` status filter bar into a crisp segmented bar with semantic status dots, tabular count pills, and aligned `X of Y traces` badge; restructured `/wallet` top-up into **USDC** (Solana / Base / Arbitrum), **Cryptocurrency** (ETH / SOL / BTC / USDT), and **QRIS** (Instant IDN) cards with rail glyphs, sub-network/coin pickers, live IDR/crypto previews, and active Postgres settlement across all three rails.

### 2026-11-29 · Multi-Role RBAC, Support Ticketing, Admin Control Tower & Static Egress IP Pool (`/admin`, `/tickets`, `/providers`, `drizzle/0011_sticky_iron_monger.sql`)
- **Database schema, seeding & tenant isolation (`lib/db/schema.ts`, `drizzle/0011_sticky_iron_monger.sql`, `lib/db/queries.ts`, `lib/db/keys.ts`, `lib/db/seed.ts`)**: Added `role`/`name`/`status` on `console_users`, tenant `user_id` scoping on `api_keys`/`ledger_entries`/`traces`/`combos` (+ `combos.is_system`), trace IP/account telemetry columns, `egress_ips` pool table, per-provider IP caps (`max_accounts_per_ip`, `require_static_ip`, `ip_strategy`) + `gateway_provider_accounts.egress_ip_id` & usage counters, `tickets` + `ticket_messages`, and `audit_logs`; installed `undici`, migrated & seeded `admin@cortexgate.ai` (`role: "admin"`, `cortexgate-admin`) alongside `demo@cortexgate.ai` (`role: "user"`, `cortexgate-demo`), 4 Static IPs, and sample tickets.
- **RBAC auth & route guards (`lib/auth.ts`, `lib/auth-guard.ts`, `proxy.ts`, `app/auth/actions.ts`, `app/auth/page.tsx`, `components/auth/AuthForm.tsx`, `components/console/ConsoleShell.tsx`)**: Embedded signed `role` in `cg_session`, added active-DB-backed `requireAdmin()` & `requireSession()`, protected `/admin`, `/providers`, `/publisher` against non-admin access (`/dashboard?denied=admin`), granted `$2.00` `STARTER CREDIT` on new sign-ups, added role-aware navigation & email/role identity badge in `ConsoleShell`, and surfaced 1-click Admin/User demo fillers on `/auth`.
- **Static Egress IP Pool & Per-IP Account Limit enforcement (`lib/providers/egress.ts`, `lib/providers/settings.ts`, `lib/providers/gateway.ts`, `lib/providers/workers.ts`, `app/providers/actions.ts`, `app/api/v1/chat/completions/route.ts`, `components/providers/*`)**: Implemented `undici` `ProxyAgent` & `localAddress` dispatchers, transactional `pg_advisory_xact_lock` enforcement of `maxAccountsPerIp` across manual add, bulk auto-balance, account re-enable, and IP reassignment, structured `{ ok, error }` UI error feedback, wallet balance `402` enforcement, and trace recording of `userId`/`egressIpLabel`/`accountLabel`.
- **Support Ticketing & Admin Control Tower (`app/tickets/*`, `components/tickets/*`, `lib/server-health.ts`, `app/admin/*`, `components/admin/*`, `app/api/admin/metrics/route.ts`)**: Built unified `/tickets` desk (User creation with linked traces & SLA timers; Admin triage with status/priority/assignment & hidden `isInternal` staff notes) and 4-tab `/admin` Control Tower (Live Node/Event-Loop/OS/PostgreSQL/Golden-Signals/Circuit/DLQ telemetry + 5s auto-refresh, Users & Wallets management + manual credit adjustments, Global Traces & Static IP Fleet, and Audit Log).
- **Verification**: `npm run typecheck` exit 0, `npm test` **55/55**, `npm run test:db` **24/24**, `npm run test:e2e` **11/11**, `npm run build` exit 0 (32 routes), and live Playwright verification across `1440x900` & `390x844` in `aurora` & `graphite` themes with 0 errors and 0 overflow.

---

## 2026-11-30 - Staging Mode Architecture, Guardrails & Isolated Environment

- **Runtime policy & anti-cross-contamination engine** ([lib/env.ts](lib/env.ts)): Added explicit `CORTEXGATE_ENV` resolution (`development | staging | production`), `assertDatabaseMatchesEnv()` blocking production DB markers inside staging and staging DB markers inside production, `checkStagingSecretHygiene()`, `isUpstreamHostAllowedInStaging()` (`simulated` default, `allowlist`, or `live`), API key prefix segregation (`sk-cg-stg-*`), and financial caps (`$500` wallet deposit / `$1,000` admin adjust).
- **Database, scripts, keys & wallet enforcement** ([lib/db/queries.ts](lib/db/queries.ts), [lib/db/keys.ts](lib/db/keys.ts), [lib/db/seed.ts](lib/db/seed.ts), [app/wallet/actions.ts](app/wallet/actions.ts), [app/admin/actions.ts](app/admin/actions.ts), [scripts/db-dump.sh](scripts/db-dump.sh), [scripts/db-restore.sh](scripts/db-restore.sh)): Enforced cross-env DB lock in `getDb()`/`getReadDb()`, cross-env API key rejection in `verifyKey()` and `/api/v1/chat/completions`, structured `DepositActionResult` cap handling in [components/wallet/TopUpTerminal.tsx](components/wallet/TopUpTerminal.tsx) and [components/wallet/WalletView.tsx](components/wallet/WalletView.tsx), and dump/restore cross-environment safety checks.
- **Outbound LLM guardrails, SEO crawler lock & perimeter gate** ([lib/providers/gateway.ts](lib/providers/gateway.ts), [lib/providers/settings.ts](lib/providers/settings.ts), [lib/providers/egress.ts](lib/providers/egress.ts), [app/providers/actions.ts](app/providers/actions.ts), [proxy.ts](proxy.ts), [app/robots.ts](app/robots.ts), [app/layout.tsx](app/layout.tsx), [app/api/health/route.ts](app/api/health/route.ts)): Intercepted outbound calls cleanly under staging `simulated`/`allowlist` modes, enforced dynamic `Disallow: /` in `robots.txt`, `noindex/nofollow` + `X-Robots-Tag`, optional `CORTEXGATE_STAGING_BASIC_AUTH` gate in `proxy.ts`, and fail-closed `REQUIRE_DATABASE` reporting in `/api/health`.
- **UI visibility & Control Tower inspector** ([components/ui/EnvironmentContext.tsx](components/ui/EnvironmentContext.tsx), [components/ui/StagingBanner.tsx](components/ui/StagingBanner.tsx), [components/console/ConsoleShell.tsx](components/console/ConsoleShell.tsx), [components/site/SiteHeader.tsx](components/site/SiteHeader.tsx), [components/admin/AdminControlTower.tsx](components/admin/AdminControlTower.tsx), [components/status/StatusDashboard.tsx](components/status/StatusDashboard.tsx), [lib/server-health.ts](lib/server-health.ts)): Surfaced `STAGING` badges, boundary banner, and a live **Environment & Staging Guardrails** inspection table on `/admin`.
- **Tooling & isolated cluster setup** ([STAGING.md](STAGING.md), [.env.staging.example](.env.staging.example), [scripts/staging-check.ts](scripts/staging-check.ts), [scripts/staging-setup.ts](scripts/staging-setup.ts), [scripts/staging-run.ts](scripts/staging-run.ts), [tests/staging.test.mts](tests/staging.test.mts)): Provisioned isolated local `cortexgate_staging` PostgreSQL database with sanitized synthetic accounts (`demo@staging.cortexgate.local` / `admin@staging.cortexgate.local`) and added `staging:check`, `staging:setup`, `staging:reset`, `staging:build`, `staging:start`, and `staging:dev` scripts.
- **Verification**: `npm run typecheck` exit 0, `npm test` **62/62**, `npm run test:db` **24/24**, `npm run test:e2e` **11/11**, `npm run build` exit 0 (32 routes), `npm run staging:check` 7 pass / 1 warn / 0 block (warn: `CORTEXGATE_STAGING_BASIC_AUTH` unset).

## 2026-11-30 - Staging Browser Pass & Duplicate-Key Repair

Ran the app from `npm run staging:build` + `npm run staging:start` (port 3100, `CORTEXGATE_ENV=staging`,
simulated upstream) and drove it in a real browser as `admin@staging.cortexgate.local`.

- **Fixed: every duplicate-key branch was dead code** ([lib/db/errors.ts](lib/db/errors.ts), [app/auth/actions.ts](app/auth/actions.ts), [app/combos/actions.ts](app/combos/actions.ts), [app/providers/actions.ts](app/providers/actions.ts), [app/tickets/actions.ts](app/tickets/actions.ts), [app/wallet/actions.ts](app/wallet/actions.ts)): drizzle 0.45 throws `DrizzleQueryError` with the `pg` error on `cause`, so `error.code === "23505"` never matched. Signing up with an existing address rendered the error boundary instead of "That email already has an account"; the same blind spot covered combo slugs, egress IPs, ticket-number allocation and wallet idempotency. `pgError()` walks the cause chain; all five sites use it. Verified live on `/auth`.
- **Fixed: `/admin` guardrails table collapsed at 390** ([components/admin/AdminControlTower.tsx](components/admin/AdminControlTower.tsx), [app/admin/admin.module.css](app/admin/admin.module.css)): four prose columns at `width: 100%` squeezed the observed-state cell to about two words per line. The table now holds a `760px` floor inside the existing `.tableWrap` scroll box, which also gained `role="region"`, an accessible name and `tabIndex={0}` so keyboard users can reach and arrow-scroll it.
- **Verified in the browser** (Chromium, 1440/1024/768/390; aurora + graphite): 15 routes × 4 widths with 0 horizontal overflow and 0 page errors; `STAGING` badge in the shell, header, `/wallet`, `/status` and `/admin`; the 8-row guardrail table reporting 7 PASS and the expected WARN; `robots.txt` `Disallow: /`, `X-Robots-Tag: noindex, nofollow, noarchive`, `x-cortexgate-env: staging`; keyboard focus rings on nav links, theme and account buttons; `Meta+K` opens search and `Escape` closes it.
- **Verified the guardrails end to end**: `CORTEXGATE_STAGING_BASIC_AUTH` gate returns 401 without credentials, 200 with them, and leaves `/api/health` reachable for load-balancer probes; `/api/health` returns 503 with an unreachable `DATABASE_URL`; a `$25` deposit credits a `stg_dep_` ledger row; a `$600` deposit is refused both client-side ("Enter an amount between $5 and $500") and server-side; a newly issued key is `sk-cg-stg-*` and `POST /api/v1/chat/completions` answers in simulated mode, $0 upstream, with the trace landing in `/logs`.
- **Checks**: `npm run typecheck` exit 0, `npm test` **63/63**, `npm run test:db` **24/24**, `npm run test:e2e` **11/11**, `npm run build` exit 0 (32 routes), `npm run staging:check` 7 pass / 1 warn.
- **Rollback**: both fixes are source-only (one new helper module, five call-site substitutions, one CSS class, three element attributes). No schema migration, no environment variable, no stored data change; `git revert` of this commit restores the previous behaviour.
- **Open**: the headless WebKit tab in this environment paints nothing at all (confirmed against plain inline HTML), so the visual evidence is Chromium-only; and `scripts/staging-setup.ts` seeds ledger rows for `usr_stg_demo` only, so a freshly seeded admin console shows fixture balances until its first real credit.

## 2026-11-30 - Operator Announcements (banner, feed, Control Tower tab)

- **Schema & migration** ([lib/db/schema.ts](lib/db/schema.ts), [drizzle/0012_smiling_robbie_robertson.sql](drizzle/0012_smiling_robbie_robertson.sql)): added `announcements` (title, body, tone, same-origin `href` + `link_label`, `priority`, `active`, `starts_at`, `ends_at`) with an `(active, priority)` index; applied to both the dev and staging clusters.
- **Domain rules** ([lib/announcements.ts](lib/announcements.ts)): one place for the half-open window (`starts_at <= now < ends_at`), priority ordering, same-origin link validation, field limits and the snake_case wire shape. Unit-tested for windows, ordering, link safety and every rejected field.
- **Public endpoint** ([app/api/v1/announcements/route.ts](app/api/v1/announcements/route.ts)): `GET /api/v1/announcements` serves only active rows inside their window, highest priority first, with a SHA-256 ETag and `304` support. `cache-control: must-revalidate` (not `max-age`) so publishing shows at once; drafts, scheduled and expired rows never leave the server.
- **Site banner** ([components/site/AnnouncementBanner.tsx](components/site/AnnouncementBanner.tsx), [app/layout.tsx](app/layout.tsx)): mounted in the root layout and fetched after mount, so every prerendered page stays static. Dismissal is per-announcement in `localStorage`, the next live row takes its place, and the bar measures itself into `--cg-announcement-h`, which [ConsoleShell](components/console/ConsoleShell.tsx) uses to start the fixed sidebar and sticky topbar below it. Tone rides on surface tint and border only: the status inks measure 4.2:1 (info) on their own tints, so copy uses `--fg`/`--fg-secondary` (8.2-17.8:1 across all four tones and both schemes).
- **Admin surface** ([components/admin/AnnouncementManager.tsx](components/admin/AnnouncementManager.tsx), [app/admin/actions.ts](app/admin/actions.ts), [app/admin/page.tsx](app/admin/page.tsx)): fifth Control Tower tab with create/edit/publish/delete, a live/draft/scheduled/expired status per row, and every mutation audited (`announcement.create|update|publish|unpublish|delete`). All four actions start with `requireAdmin()`; validation runs on the server.
- **Verified in the browser** (staging, Chromium, 1440/1024/768/390, aurora + graphite): 15 routes x 4 widths with 0 overflow and 0 page errors, banner above the shell with the sidebar starting at its bottom edge, dismiss persistence across reload, highest-priority row winning the bar, fallback to the next live row on unpublish, scheduled and expired rows excluded from the feed and labelled `SCHEDULED`/`EXPIRED` in `/admin`; external `href` and blank title rejected server-side; `304` on `If-None-Match`.
- **Checks**: `npm run typecheck` exit 0, `npm test` **65/65**, `npm run test:db` **25/25**, `npm run test:e2e` **11/11**, `npm run build` exit 0 (**33** routes, 7 API), `npm run staging:check` 7 pass / 1 warn.
- **Open**: `--cg-announcement-h` is set client-side, so a prerendered page briefly has no offset before hydration (the bar itself is also client-only).
- **Live polling** ([components/site/AnnouncementBanner.tsx](components/site/AnnouncementBanner.tsx)): the banner re-reads the feed every 60s from the completion of the previous request (never stacking), sends `if-none-match` so an unchanged feed costs a bodiless `304`, and skips the state write when a revalidated body is byte-identical. It pauses while the tab is hidden or `navigator.onLine` is false, resumes immediately on `visibilitychange` or the `online` event, and keeps the last good feed on failure. Verified: a row published from `psql` appeared in an open tab without a reload, withdrawal removed the bar and cleared `--cg-announcement-h`, a polled-in banner moved the console's fixed sidebar from 0 to 38px, and a long row re-measured 143px at 390 with 0 overflow. Rolling logs: the 60s interval is a component constant, not a setting.
