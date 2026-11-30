import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  AnnouncementTone,
  ApiSurface,
  CachePolicy,
  Combo,
  ComboStep,
  ConsoleUserStatus,
  EgressIpHealth,
  EgressIpMode,
  IpStrategy,
  LedgerType,
  ModelCategory,
  PolicyRow,
  Provider,
  ReasoningEffort,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  Trace,
  UserRole,
} from "@/lib/data";

// Every USD amount is micro-USD (× 1_000_000) as bigint: int4 caps at $2,147 and balances exceed it.
export const providers = pgTable("providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  poolNodes: integer("pool_nodes").notNull(),
  medianTtftMs: integer("median_ttft_ms").notNull(),
  failoverRatePct: doublePrecision("failover_rate_pct").notNull(),
  healthPct: doublePrecision("health_pct").notNull(),
  status: text("status").$type<Provider["status"]>().notNull(),
  spark: jsonb("spark").$type<number[]>().notNull(),
});

export const models = pgTable("models", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // No FK: the fixture catalog lists upstreams (qwen) that have no row in the nine-pool provider table.
  provider: text("provider").notNull(),
  family: text("family").notNull(),
  contextWindow: integer("context_window").notNull(),
  maxOutput: integer("max_output").notNull(),
  ttftMs: integer("ttft_ms").notNull(),
  speed: integer("speed").notNull(),
  poolInMicros: bigint("pool_in_micros", { mode: "number" }).notNull(),
  poolOutMicros: bigint("pool_out_micros", { mode: "number" }).notNull(),
  listInMicros: bigint("list_in_micros", { mode: "number" }).notNull(),
  listOutMicros: bigint("list_out_micros", { mode: "number" }).notNull(),
  discountPct: doublePrecision("discount_pct").notNull(),
  nodes: integer("nodes").notNull(),
  tags: jsonb("tags").$type<string[]>().notNull(),
  cache: text("cache").$type<CachePolicy>().notNull(),
  surfaces: jsonb("surfaces").$type<ApiSurface[]>().notNull(),
  category: text("category").$type<ModelCategory>().notNull(),
});

export const combos = pgTable("combos", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  status: text("status").$type<Combo["status"]>().notNull(),
  description: text("description").notNull(),
  volumePerWeek: integer("volume_per_week").notNull(),
  cacheHitPct: doublePrecision("cache_hit_pct").notNull(),
  avgDiscountPct: doublePrecision("avg_discount_pct").notNull(),
  activeRequests: integer("active_requests").notNull(),
  avgTtftMs: integer("avg_ttft_ms").notNull(),
  // Routing policy the studio edits; it was local React state before these columns existed.
  stickyCache: boolean("sticky_cache").notNull().default(true),
  reasoning: text("reasoning").$type<ReasoningEffort>().notNull().default("medium"),
  priceCeilingMicros: bigint("price_ceiling_micros", { mode: "number" })
    .notNull()
    .default(1_000_000),
  hedgeMs: integer("hedge_ms").notNull().default(900),
  userId: text("user_id"),
  isSystem: boolean("is_system").notNull().default(false),
}, (t) => [
  uniqueIndex("combos_slug_idx").on(t.slug),
  index("combos_user_id_idx").on(t.userId),
]);

export const comboSteps = pgTable(
  "combo_steps",
  {
    comboId: text("combo_id")
      .notNull()
      .references(() => combos.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    modelId: text("model_id").notNull(),
    role: text("role").$type<ComboStep["role"]>().notNull(),
    trigger: text("trigger").notNull(),
    rateMicros: bigint("rate_micros", { mode: "number" }).notNull(),
    cache: text("cache").$type<CachePolicy>().notNull(),
    share: doublePrecision("share").notNull(),
  },
  (t) => [primaryKey({ columns: [t.comboId, t.position] })],
);

export const traces = pgTable(
  "traces",
  {
    id: text("id").primaryKey(),
    // Display-only string: `time` is a clock label ("14:02:11"). Ordering uses `recordedAt`, because
    // a clock label sorts wrong the moment a trace crosses midnight.
    time: text("time").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    route: text("route").notNull(),
    modelId: text("model_id").notNull(),
    pop: text("pop").notNull(),
    ttftMs: integer("ttft_ms").notNull(),
    tokensIn: integer("tokens_in").notNull(),
    tokensOut: integer("tokens_out").notNull(),
    costMicros: bigint("cost_micros", { mode: "number" }).notNull(),
    status: text("status").$type<Trace["status"]>().notNull(),
    // Reasoning is counted, never stored: the product promises zero retention of model output.
    reasoningTokens: integer("reasoning_tokens").notNull().default(0),
    // The ask percentage the request was billed at; null when no provider priced it.
    askPct: doublePrecision("ask_pct"),
    note: text("note"),
    userId: text("user_id"),
    egressIpId: text("egress_ip_id"),
    egressIpLabel: text("egress_ip_label"),
    accountLabel: text("account_label"),
  },
  (t) => [
    index("traces_recorded_at_idx").on(t.recordedAt, t.id),
    index("traces_status_recorded_idx").on(t.status, t.recordedAt),
    index("traces_pop_recorded_idx").on(t.pop, t.recordedAt),
    index("traces_user_id_idx").on(t.userId, t.recordedAt),
  ],
);

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: text("id").primaryKey(),
    // Display-only date label ("Nov 24") from the fixture, not a resolvable instant.
    date: text("date").notNull(),
    // The ordering key. `date` is minute-resolution text, so two deposits in one minute tie.
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    type: text("type").$type<LedgerType>().notNull(),
    rail: text("rail").notNull(),
    reference: text("reference").notNull(),
    txHash: text("tx_hash").notNull(),
    tokens: integer("tokens").notNull(),
    amountMicros: bigint("amount_micros", { mode: "number" }).notNull(),
    balanceAfterMicros: bigint("balance_after_micros", { mode: "number" }).notNull(),
    // Client-supplied key prevents duplicate deposit credits when a submit is retried.
    idempotencyKey: text("idempotency_key"),
    userId: text("user_id"),
  },
  (t) => [
    index("ledger_entries_recorded_at_idx").on(t.recordedAt),
    uniqueIndex("ledger_entries_idempotency_idx").on(t.idempotencyKey),
    index("ledger_entries_user_id_idx").on(t.userId, t.recordedAt),
  ],
);

export const publisherNodes = pgTable("publisher_nodes", {
  id: text("id").primaryKey(),
  alias: text("alias").notNull(),
  region: text("region").notNull(),
  pop: text("pop").notNull(),
  models: jsonb("models").$type<string[]>().notNull(),
  rateMicros: bigint("rate_micros", { mode: "number" }).notNull(),
  ttftMs: integer("ttft_ms").notNull(),
  earned24hMicros: bigint("earned_24h_micros", { mode: "number" }).notNull(),
  healthPct: doublePrecision("health_pct").notNull(),
  active: boolean("active").notNull(),
});

export const pops = pgTable("pops", {
  code: text("code").primaryKey(),
  city: text("city").notNull(),
  region: text("region").notNull(),
  p99Ms: doublePrecision("p99_ms").notNull(),
  uptimePct: doublePrecision("uptime_pct").notNull(),
  uptime90: jsonb("uptime_90").$type<number[]>().notNull(),
});

export const statusRegions = pgTable("status_regions", {
  pop: text("pop").primaryKey(),
  city: text("city").notNull(),
  uptimePct: doublePrecision("uptime_pct").notNull(),
  poolNodes: integer("pool_nodes").notNull(),
  medianTtftMs: integer("median_ttft_ms").notNull(),
  p99Ms: doublePrecision("p99_ms").notNull(),
  spark: jsonb("spark").$type<number[]>().notNull(),
});

export const policyRows = pgTable("policy_rows", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  scope: text("scope").notNull(),
  action: text("action").notNull(),
  status: text("status").$type<PolicyRow["status"]>().notNull(),
  detail: text("detail").notNull(),
});

export const apiKeys = pgTable("api_keys", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // Display prefix ("sk-cg-9e21...4f0a"). Never sufficient to authenticate on its own.
  prefix: text("prefix").notNull(),
  // SHA-256 of the secret. The plaintext exists only in the response that created it.
  keyHash: text("key_hash"),
  allowedRoutes: jsonb("allowed_routes").$type<string[]>().notNull(),
  spendMicros: bigint("spend_micros", { mode: "number" }).notNull(),
  // Worst-case budget held for in-flight requests so parallel streams cannot overshoot capMicros.
  reservedMicros: bigint("reserved_micros", { mode: "number" }).notNull().default(0),
  capMicros: bigint("cap_micros", { mode: "number" }).notNull(),
  // Relative display string ("4s ago"): cannot become a timestamp without inventing a base instant.
  lastUsed: text("last_used").notNull(),
  zeroRetention: boolean("zero_retention").notNull(),
  createdAt: text("created_at").notNull(),
  userId: text("user_id"),
}, (table) => [
  uniqueIndex("api_keys_key_hash_idx").on(table.keyHash),
  index("api_keys_user_id_idx").on(table.userId),
]);

// Static outbound IP pool for provider account isolation and anti-ban pinning.
export const egressIps = pgTable(
  "egress_ips",
  {
    id: text("id").primaryKey(),
    label: text("label").notNull(),
    ipAddress: text("ip_address").notNull(),
    region: text("region").notNull(),
    mode: text("mode").$type<EgressIpMode>().notNull().default("proxy_url"),
    proxyUrlSealed: text("proxy_url_sealed"),
    maxAccountsGlobal: integer("max_accounts_global").notNull().default(10),
    enabled: boolean("enabled").notNull().default(true),
    healthStatus: text("health_status").$type<EgressIpHealth>().notNull().default("healthy"),
    lastLatencyMs: integer("last_latency_ms"),
    lastCheckedAt: text("last_checked_at"),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("egress_ips_ip_address_idx").on(t.ipAddress)],
);

// Provider config editable from the UI. id matches the adapter id in lib/providers/registry.ts.
export const gatewayProviders = pgTable("gateway_providers", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  protocol: text("protocol").notNull(), // "openai" | "anthropic" | "responses"
  baseUrl: text("base_url").notNull(), // "" means "fall back to <PREFIX>_BASE_URL"
  enabled: boolean("enabled").notNull().default(true),
  askPct: doublePrecision("ask_pct").notNull().default(88),
  maxConcurrent: integer("max_concurrent").notNull().default(4),
  maxAccountsPerIp: integer("max_accounts_per_ip").notNull().default(2),
  requireStaticIp: boolean("require_static_ip").notNull().default(false),
  ipStrategy: text("ip_strategy").$type<IpStrategy>().notNull().default("strict_sticky"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const gatewayAccounts = pgTable(
  "gateway_provider_accounts",
  {
    id: text("id").primaryKey(),
    providerId: text("provider_id")
      .notNull()
      .references(() => gatewayProviders.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    // Plaintext; never returned to the client, masked in the UI.
    credential: text("credential").notNull(),
    // Only OAuth accounts carry these; a pasted token has neither and never refreshes.
    refreshToken: text("refresh_token"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    status: text("status").$type<"enabled" | "disabled" | "invalid">().notNull(),
    plan: text("plan").notNull(),
    usageNote: text("usage_note").notNull(),
    earningsMicros: bigint("earnings_micros", { mode: "number" }).notNull(),
    lastChecked: text("last_checked").notNull(),
    createdAt: text("created_at").notNull(),
    egressIpId: text("egress_ip_id").references(() => egressIps.id, { onDelete: "set null" }),
    requestsServed: integer("requests_served").notNull().default(0),
    rateLimitHits: integer("rate_limit_hits").notNull().default(0),
  },
  (t) => [
    index("gateway_accounts_provider_status_idx").on(t.providerId, t.status),
    index("gateway_accounts_provider_ip_idx").on(t.providerId, t.egressIpId),
  ],
);

export const gatewayProviderModels = pgTable(
  "gateway_provider_models",
  {
    providerId: text("provider_id")
      .notNull()
      .references(() => gatewayProviders.id, { onDelete: "cascade" }),
    modelId: text("model_id").notNull(),
    serving: boolean("serving").notNull().default(true),
    askPct: doublePrecision("ask_pct").notNull().default(88),
    marketInMicros: bigint("market_in_micros", { mode: "number" }).notNull(),
    marketOutMicros: bigint("market_out_micros", { mode: "number" }).notNull(),
    earningsMicros: bigint("earnings_micros", { mode: "number" }).notNull(),
    requests: integer("requests").notNull(),
    tokens: integer("tokens").notNull(),
    cachedTokens: integer("cached_tokens").notNull(),
  },
  (t) => [primaryKey({ columns: [t.providerId, t.modelId] })],
);

// Console operators. Password hashes are scrypt; the console is the only reader.
export const consoleUsers = pgTable(
  "console_users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<UserRole>().notNull().default("user"),
    name: text("name").notNull().default(""),
    status: text("status").$type<ConsoleUserStatus>().notNull().default("active"),
    createdAt: text("created_at").notNull(),
    lastLoginAt: text("last_login_at"),
  },
  (t) => [uniqueIndex("console_users_email_idx").on(t.email)],
);

// Support tickets raised by console users and triaged by admins.
export const tickets = pgTable(
  "tickets",
  {
    id: text("id").primaryKey(),
    ticketNumber: text("ticket_number").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => consoleUsers.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    category: text("category").$type<TicketCategory>().notNull(),
    priority: text("priority").$type<TicketPriority>().notNull(),
    status: text("status").$type<TicketStatus>().notNull(),
    assignedAdminId: text("assigned_admin_id"),
    relatedTraceId: text("related_trace_id"),
    relatedProviderId: text("related_provider_id"),
    slaDueAt: timestamp("sla_due_at", { withTimezone: true }).notNull(),
    firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tickets_ticket_number_idx").on(t.ticketNumber),
    index("tickets_user_updated_idx").on(t.userId, t.updatedAt),
    index("tickets_status_priority_sla_idx").on(t.status, t.priority, t.slaDueAt),
  ],
);

export const ticketMessages = pgTable(
  "ticket_messages",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    authorId: text("author_id").notNull(),
    authorRole: text("author_role").$type<UserRole>().notNull(),
    body: text("body").notNull(),
    isInternal: boolean("is_internal").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ticket_messages_ticket_created_idx").on(t.ticketId, t.createdAt)],
);

// Immutable admin/operator audit trail for RBAC, IP pool, and support actions.
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id").notNull(),
    actorEmail: text("actor_email").notNull(),
    actorRole: text("actor_role").$type<UserRole>().notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_created_at_idx").on(t.createdAt)],
);

// Distributed per-provider concurrency leases so N replicas share upstream maxConcurrent.
export const providerSlots = pgTable(
  "provider_slots",
  {
    id: text("id").primaryKey(),
    providerId: text("provider_id").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("provider_slots_provider_expires_idx").on(t.providerId, t.expiresAt)],
);

// Token-bucket state persisted in Postgres for multi-instance rate limiting.
export const rateLimits = pgTable("rate_limits", {
  bucketKey: text("bucket_key").primaryKey(),
  tokens: doublePrecision("tokens").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Idempotency cache for non-streaming gateway calls and mutating retries.
export const idempotencyRecords = pgTable(
  "idempotency_records",
  {
    key: text("key").primaryKey(),
    route: text("route").notNull(),
    requestHash: text("request_hash").notNull(),
    statusCode: integer("status_code").notNull(),
    headers: jsonb("headers").$type<Record<string, string>>().notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("idempotency_records_expires_idx").on(t.expiresAt)],
);

// Transactional outbox / async queue with bounded retries and Dead Letter Queue (DLQ).
export const backgroundJobs = pgTable(
  "background_jobs",
  {
    id: text("id").primaryKey(),
    topic: text("topic").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").$type<"pending" | "completed" | "dlq">().notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    lastError: text("last_error"),
    runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("background_jobs_status_run_idx").on(t.status, t.runAt)],
);

// Operator announcements surfaced by the site banner and /api/v1/announcements.
export const announcements = pgTable(
  "announcements",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    tone: text("tone").$type<AnnouncementTone>().notNull().default("info"),
    href: text("href"),
    linkLabel: text("link_label"),
    priority: integer("priority").notNull().default(0),
    active: boolean("active").notNull().default(true),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("announcements_active_priority_idx").on(t.active, t.priority)],
);
