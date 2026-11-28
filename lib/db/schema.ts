import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  ApiKeyRow,
  ApiSurface,
  CachePolicy,
  Combo,
  ComboStep,
  LedgerRow,
  LedgerType,
  ModelCategory,
  PolicyRow,
  Pop,
  Provider,
  PublisherNode,
  ReasoningEffort,
  StatusRegion,
  Trace,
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
}, (t) => [uniqueIndex("combos_slug_idx").on(t.slug)]);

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

export const traces = pgTable("traces", {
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
});

export const ledgerEntries = pgTable("ledger_entries", {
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
});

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
  capMicros: bigint("cap_micros", { mode: "number" }).notNull(),
  // Relative display string ("4s ago"): cannot become a timestamp without inventing a base instant.
  lastUsed: text("last_used").notNull(),
  zeroRetention: boolean("zero_retention").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [uniqueIndex("api_keys_key_hash_idx").on(table.keyHash)]);

// Provider config editable from the UI. id matches the adapter id in lib/providers/registry.ts.
export const gatewayProviders = pgTable("gateway_providers", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  protocol: text("protocol").notNull(), // "openai" | "anthropic" | "responses"
  baseUrl: text("base_url").notNull(), // "" means "fall back to <PREFIX>_BASE_URL"
  enabled: boolean("enabled").notNull().default(true),
  askPct: doublePrecision("ask_pct").notNull().default(88),
  maxConcurrent: integer("max_concurrent").notNull().default(4),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const gatewayAccounts = pgTable("gateway_provider_accounts", {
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
});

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
    createdAt: text("created_at").notNull(),
    lastLoginAt: text("last_login_at"),
  },
  (t) => [uniqueIndex("console_users_email_idx").on(t.email)],
);
