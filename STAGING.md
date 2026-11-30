# CortexGate Staging Mode Rules & Operations

Staging exists to mirror production architecture (Next.js 16 + centralized PostgreSQL + distributed locks/queues + SSE streaming) under hard guardrails so QA, load testing, and release checks can run without risking production data, customer PII, or live upstream LLM spend.

## 1. Mandatory Rules & Boundaries

1. **Explicit Environment Flag (`CORTEXGATE_ENV=staging`)**:
   - Next.js hardcodes `NODE_ENV=production` for both staging and production builds (`next build` / `next start`).
   - CortexGate resolves runtime mode via `getRuntimeEnv()` in [lib/env.ts](lib/env.ts) using `CORTEXGATE_ENV=staging`.
2. **Strict Database Isolation (Anti-Cross-Contamination)**:
   - Staging MUST connect to its own isolated PostgreSQL database (for example `cortexgate_staging`), never the production cluster or schema.
   - `getDb()` and `getReadDb()` call `assertDatabaseMatchesEnv()` before opening any `pg` `Pool`:
     - Staging runtime **blocks** any `DATABASE_URL` or `DATABASE_REPLICA_URL` containing `prod` or `production` host/database markers.
     - Production runtime **blocks** any target containing `staging` or `stg` markers.
     - Setting `CORTEXGATE_STAGING_STRICT_DB=true` (and CLI scripts `staging:check`, `staging:setup`, `staging:reset`) additionally requires `"staging"` or `"stg"` in the database name or host.
   - `scripts/db-restore.sh` refuses to restore `prod` dumps into `staging` or `staging` dumps into `production`, and requires `CONFIRM_DB_RESTORE=yes` before overwriting rows.
3. **Outbound LLM Spend Guardrail (`CORTEXGATE_STAGING_UPSTREAM_MODE`)**:
   - **`simulated` (default in staging)**: Auth, API key verification, rate limits, concurrency leases, billing math (`resolvePrice` / `costMicros`), quota reservation, outbox jobs, and trace logging all run against PostgreSQL, while outbound HTTP calls to external LLM providers are intercepted locally at **$0 real upstream cost** and tagged `[staging:simulated]`.
   - **`allowlist`**: Allows live HTTP calls ONLY to hosts matching `CORTEXGATE_STAGING_UPSTREAM_ALLOWLIST` (defaults to `127.0.0.1,localhost,::1`) and returns `503 staging_upstream_blocked` for any external vendor host such as `api.openai.com` or `api.anthropic.com`.
   - **`live`**: Explicit opt-in for pre-release smoke tests against real providers.
   - OAuth device flow actions (`startConnect` / `finishConnect`), background OAuth token refreshes, and egress IP connectivity probes also honor this outbound guardrail.
4. **API Key & Financial Segregation**:
   - Keys issued in staging always use prefix **`sk-cg-stg-`** (`sk-cg-stg-demo-*` for seeded staging keys).
   - **Cross-env rejection**: Production `/api/v1/chat/completions` and `verifyKey()` reject `sk-cg-stg-*` keys with `401`; staging rejects `sk-cg-live-*` keys.
   - Staging wallet top-ups (`app/wallet/actions.ts`) are capped at **`$500` per transaction** (configurable via `CORTEXGATE_STAGING_MAX_DEPOSIT_USD`, max `$5,000`) and stamped with `stg_dep_` references.
   - Admin credit adjustments (`app/admin/actions.ts`) are bounded to `[-$1,000, +$1,000]` by default (`CORTEXGATE_STAGING_MAX_ADMIN_ADJUST_USD`) and log `environment: "staging"` in `audit_logs`.
5. **No Real Customer PII or Live Production Credentials**:
   - Never run unmasked production dumps into staging.
   - `npm run staging:setup` and `npm run staging:reset` apply Drizzle migrations cleanly and seed synthetic accounts (`demo@staging.cortexgate.local`, `admin@staging.cortexgate.local`), sandbox egress proxy records, and zero real OAuth credentials.
6. **Secret Hygiene & Perimeter Locking**:
   - `CORTEXGATE_SESSION_SECRET` and `CORTEXGATE_SECRET` MUST be unique per environment (`>= 16` chars, distinct from each other and from local dev defaults) so production cookies or sealed credentials never validate across environments.
   - Setting `CORTEXGATE_STAGING_BASIC_AUTH=user:pass` activates an HTTP Basic Auth perimeter gate in `proxy.ts` across public and console routes.
7. **Crawler & Search Engine Exclusion (`noindex`)**:
   - `app/robots.ts` dynamically serves `Disallow: /` with no sitemap in staging.
   - `app/layout.tsx` sets `robots: { index: false, follow: false, nocache: true }`.
   - `proxy.ts` attaches `X-Robots-Tag: noindex, nofollow, noarchive` and `X-CortexGate-Env: staging` to matched responses.
8. **Fail-Closed Health & Clear Operator Visibility**:
   - `REQUIRE_DATABASE` defaults to `true` in staging so `GET /api/health` returns HTTP `503` whenever PostgreSQL is unreachable or any database boundary check fails.
   - `ConsoleShell`, `SiteHeader`, `/wallet`, `/status`, and `/admin` (Control Tower -> **Environment & Staging Guardrails**) display unmistakable `STAGING` badges and live rule status.

## 2. Commands

Copy `.env.staging.example` to `.env.staging` (gitignored) and fill strong secrets:

```bash
cp .env.staging.example .env.staging
```

Provision and operate staging:

| Command | Purpose |
|---|---|
| `npm run staging:check` | Run preflight validation for every staging rule (exits non-zero on block; add `-- --strict` to fail on warnings too) |
| `npm run staging:setup` | Run Drizzle migrations and seed sanitized synthetic staging fixtures if the staging DB is empty |
| `npm run staging:reset` | Reset staging tables cleanly and re-seed sanitized synthetic staging fixtures |
| `npm run staging:build` | Validate staging guardrails and build Next.js with `CORTEXGATE_ENV=staging` |
| `npm run staging:start` | Validate staging guardrails and start Next.js in staging mode (default port `3100`, override with `PORT=...`) |
| `npm run staging:dev` | Validate staging guardrails and start Next.js dev server in staging mode |

## 3. Multi-VPS Staging Parity Checklist

When running multiple staging backend nodes behind a Load Balancer:
1. Keep identical `.env.staging` secrets (`CORTEXGATE_SESSION_SECRET`, `CORTEXGATE_SECRET`, `CORTEXGATE_STAGING_BASIC_AUTH`) on every staging VPS.
2. Point `DATABASE_URL` across all staging nodes to a centralized PgBouncer -> PostgreSQL staging primary (separate from production!).
3. Configure the Load Balancer active health probe on `GET /api/health` expecting HTTP `200`.
4. Leave `CORTEXGATE_STAGING_UPSTREAM_MODE=simulated` (or `allowlist` pointing to an internal mock upstream) during load/failover drills.
5. Run schema migrations once via `npm run staging:setup` before rolling out new application builds across nodes.
