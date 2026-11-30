/**
 * Shared fixture data for every CortexGate surface.
 *
 * Numbers are derived, not typed twice: model discounts come from the pool and
 * list rates below, combo discounts are the traffic-weighted saving across their
 * steps, the chart series sum to the KPI totals, and the ledger closes on the
 * wallet balance. Change a rate here and the derived figures follow.
 */

export type ModelCategory =
  | "Coding"
  | "Reasoning"
  | "Fastest TTFT"
  | "Open Weights"
  | "200K+ Context"
  | "Vision";

export type ApiSurface =
  | "/v1/chat/completions"
  | "/v1/messages"
  | "/v1/responses";

export type CachePolicy = "Sticky 1h" | "Sticky 15m" | "None";

export interface Model {
  id: string;
  name: string;
  provider: string;
  family: string;
  context: number;
  maxOutput: number;
  ttftMs: number;
  speed: number;
  poolIn: number;
  poolOut: number;
  listIn: number;
  listOut: number;
  discount: number;
  nodes: number;
  tags: string[];
  cache: CachePolicy;
  surfaces: ApiSurface[];
  category: ModelCategory;
}

export interface Provider {
  id: string;
  name: string;
  poolNodes: number;
  medianTtftMs: number;
  failoverRatePct: number;
  healthPct: number;
  status: "operational" | "degraded";
  spark: number[];
}

export type ComboStepRole = "PRIMARY" | "FALLBACK 1" | "FALLBACK 2";

export interface ComboStep {
  modelId: string;
  role: ComboStepRole;
  trigger: string;
  rate: number;
  cache: CachePolicy;
  share: number;
}

export interface Combo {
  id: string;
  slug: string;
  name: string;
  status: "active" | "paused";
  description: string;
  steps: ComboStep[];
  volumePerWeek: number;
  cacheHitPct: number;
  avgDiscountPct: number;
  activeRequests: number;
  avgTtftMs: number;
  stickyCache: boolean;
  reasoning: ReasoningEffort;
  priceCeilingMicros: number;
  hedgeMs: number;
  userId?: string | null;
  isSystem?: boolean;
}

export type TraceStatus = "200 OK" | "CACHE HIT" | "FAILOVER" | "BLOCKED";

export type ReasoningEffort = "off" | "low" | "medium" | "high";

export interface Trace {
  id: string;
  time: string;
  route: string;
  modelId: string;
  pop: string;
  ttftMs: number;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  status: TraceStatus;
  /** Counted, never stored as text: the product promises zero retention of model output. */
  reasoningTokens?: number;
  /** The ask percentage this request was billed at; absent when no provider priced it. */
  askPct?: number;
  note?: string;
  userId?: string | null;
  egressIpId?: string | null;
  egressIpLabel?: string | null;
  accountLabel?: string | null;
}

export type LedgerType = "DEPOSIT" | "USAGE SETTLEMENT" | "STARTER CREDIT";

export interface LedgerRow {
  id: string;
  date: string;
  type: LedgerType;
  rail: string;
  reference: string;
  txHash: string;
  tokens: number;
  amount: number;
  balanceAfter: number;
  userId?: string | null;
}

export interface PublisherNode {
  id: string;
  alias: string;
  region: string;
  pop: string;
  models: string[];
  rate: number;
  ttftMs: number;
  earned24h: number;
  healthPct: number;
  active: boolean;
}

export interface Pop {
  code: string;
  city: string;
  region: string;
  p99Ms: number;
  uptimePct: number;
  uptime90: number[];
}

export interface StatusRegion {
  pop: string;
  city: string;
  uptimePct: number;
  poolNodes: number;
  medianTtftMs: number;
  p99Ms: number;
  spark: number[];
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  defaultOpen: boolean;
}

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  allowedRoutes: string[];
  spend: number;
  cap: number;
  lastUsed: string;
  zeroRetention: boolean;
  createdAt: string;
  userId?: string | null;
}

export type UserRole = "admin" | "user";
export type ConsoleUserStatus = "active" | "suspended";

export interface ConsoleUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: ConsoleUserStatus;
  createdAt: string;
  lastLoginAt: string | null;
}

export type EgressIpMode = "proxy_url" | "local_interface";
export type EgressIpHealth = "healthy" | "degraded" | "offline";
export type IpStrategy = "strict_sticky" | "round_robin" | "least_loaded";

export interface EgressIpView {
  id: string;
  label: string;
  ipAddress: string;
  region: string;
  mode: EgressIpMode;
  hasProxyUrl: boolean;
  maskedProxyUrl: string | null;
  maxAccountsGlobal: number;
  enabled: boolean;
  healthStatus: EgressIpHealth;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  notes: string;
  createdAt: string;
  assignedAccountCount?: number;
}

export type TicketCategory =
  | "billing"
  | "routing"
  | "api_key"
  | "provider"
  | "account"
  | "other";

export type TicketPriority = "low" | "normal" | "high" | "urgent";

export type TicketStatus =
  | "open"
  | "in_progress"
  | "waiting_user"
  | "resolved"
  | "closed";

export interface TicketRow {
  id: string;
  ticketNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  assignedAdminId: string | null;
  assignedAdminEmail?: string | null;
  relatedTraceId: string | null;
  relatedProviderId: string | null;
  slaDueAt: string;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
}

export interface TicketMessageRow {
  id: string;
  ticketId: string;
  authorId: string;
  authorRole: UserRole;
  authorEmail?: string;
  authorName?: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export interface AuditLogRow {
  id: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

/** Tone an announcement banner paints with; maps to the status tokens only. */
export type AnnouncementTone = "info" | "success" | "warn" | "danger";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
  /** Same-origin path only; the server rejects anything else. */
  href: string | null;
  linkLabel: string | null;
  /** Higher wins; ties fall back to the newest `createdAt`. */
  priority: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Shown when there is no database, so the banner and the API have a shape to render. */
export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "ann_fixture_release",
    title: "Pooled routing now covers five upstreams",
    body: "Combo failover, price ceilings and per-key caps apply to every provider in the orderbook.",
    tone: "info",
    href: "/models",
    linkLabel: "See the orderbook",
    priority: 10,
    active: true,
    startsAt: "2026-11-20T00:00:00.000Z",
    endsAt: null,
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
  },
  {
    id: "ann_fixture_payouts",
    title: "Publisher payouts settle hourly",
    body: "Capacity earnings now clear every hour instead of daily; the ledger shows each settlement row.",
    tone: "success",
    href: "/publisher",
    linkLabel: "Publisher console",
    priority: 5,
    active: true,
    startsAt: null,
    endsAt: null,
    createdAt: "2026-11-24T12:00:00.000Z",
    updatedAt: "2026-11-24T12:00:00.000Z",
  },
];

export interface DocsNavItem {
  label: string;
  href: string;
  mono?: boolean;
}

export interface DocsNavGroup {
  title: string;
  items: DocsNavItem[];
}

export interface PresetResponse {
  modelId: string;
  label: string;
  language: string;
  body: string;
}

export interface PresetMetrics {
  ttftMs: number;
  speed: number;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  savedPct: number;
}

export interface PlaygroundPreset {
  id: string;
  name: string;
  prompt: string;
  systemPrompt: string;
  responses: PresetResponse[];
  metrics: PresetMetrics;
}

export interface PolicyRow {
  id: string;
  name: string;
  scope: string;
  action: string;
  status: "enforced" | "available";
  detail: string;
}

export interface WaterfallStage {
  label: string;
  detail: string;
  ms: number;
  dashed?: boolean;
}

export interface TraceWaterfall {
  id: string;
  statusLabel: string;
  totalMs: number;
  stages: WaterfallStage[];
  tokens: {
    input: number;
    cached: number;
    output: number;
    listCost: number;
    actualCost: number;
    savedPct: number;
  };
  attestation: string;
}

/* ---------------------------------------------------------------------------
 * Rates
 * ------------------------------------------------------------------------ */

export const MODELS: Model[] = [
  {
    id: "anthropic/claude-3.7-sonnet",
    name: "Claude 3.7 Sonnet",
    provider: "anthropic",
    family: "Claude",
    context: 200000,
    maxOutput: 64000,
    ttftMs: 118,
    speed: 108,
    poolIn: 0.66,
    poolOut: 3.3,
    listIn: 3,
    listOut: 15,
    discount: 78,
    nodes: 3180,
    tags: ["200K", "CACHE", "VISION", "TOOLS"],
    cache: "Sticky 1h",
    surfaces: ["/v1/messages", "/v1/chat/completions", "/v1/responses"],
    category: "Coding",
  },
  {
    id: "openai/gpt-5",
    name: "GPT-5",
    provider: "oi",
    family: "GPT",
    context: 400000,
    maxOutput: 128000,
    ttftMs: 104,
    speed: 122,
    poolIn: 0.58,
    poolOut: 2.32,
    listIn: 2.5,
    listOut: 10,
    discount: 76.8,
    nodes: 1480,
    tags: ["400K", "CACHE", "VISION", "TOOLS"],
    cache: "Sticky 1h",
    surfaces: ["/v1/chat/completions", "/v1/responses", "/v1/messages"],
    category: "Reasoning",
  },
  {
    id: "google/gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    provider: "google",
    family: "Gemini",
    context: 1000000,
    maxOutput: 65536,
    ttftMs: 132,
    speed: 96,
    poolIn: 0.29,
    poolOut: 2.32,
    listIn: 1.25,
    listOut: 10,
    discount: 76.8,
    nodes: 2260,
    tags: ["1M", "VISION", "TOOLS"],
    cache: "Sticky 1h",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Vision",
  },
  {
    id: "deepseek/deepseek-v4",
    name: "DeepSeek V4",
    provider: "deepseek",
    family: "DeepSeek",
    context: 128000,
    maxOutput: 32768,
    ttftMs: 82,
    speed: 174,
    poolIn: 0.07,
    poolOut: 0.11,
    listIn: 0.28,
    listOut: 0.42,
    discount: 75,
    nodes: 1840,
    tags: ["128K", "OPEN WEIGHTS", "CACHE"],
    cache: "Sticky 15m",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Fastest TTFT",
  },
  {
    id: "openai/o3-mini",
    name: "o3-mini",
    provider: "oi",
    family: "o-series",
    context: 200000,
    maxOutput: 100000,
    ttftMs: 168,
    speed: 78,
    poolIn: 0.26,
    poolOut: 1.04,
    listIn: 1.1,
    listOut: 4.4,
    discount: 76.4,
    nodes: 920,
    tags: ["200K", "REASONING"],
    cache: "Sticky 15m",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Reasoning",
  },
  {
    id: "meta/llama-4-405b",
    name: "Llama 4 405B",
    provider: "meta",
    family: "Llama",
    context: 1000000,
    maxOutput: 32768,
    ttftMs: 96,
    speed: 84,
    poolIn: 0.47,
    poolOut: 1.83,
    listIn: 1.8,
    listOut: 7,
    discount: 73.9,
    nodes: 1420,
    tags: ["1M", "OPEN WEIGHTS"],
    cache: "None",
    surfaces: ["/v1/chat/completions"],
    category: "Open Weights",
  },
  {
    id: "xai/grok-3",
    name: "Grok 3",
    provider: "xai",
    family: "Grok",
    context: 131072,
    maxOutput: 32768,
    ttftMs: 121,
    speed: 92,
    poolIn: 0.71,
    poolOut: 3.55,
    listIn: 3,
    listOut: 15,
    discount: 76.3,
    nodes: 760,
    tags: ["131K", "TOOLS"],
    cache: "Sticky 15m",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Reasoning",
  },
  {
    id: "mistral/mistral-large-2",
    name: "Mistral Large 2",
    provider: "mistral",
    family: "Mistral",
    context: 128000,
    maxOutput: 32768,
    ttftMs: 108,
    speed: 96,
    poolIn: 0.47,
    poolOut: 1.41,
    listIn: 2,
    listOut: 6,
    discount: 76.5,
    nodes: 620,
    tags: ["128K", "OPEN WEIGHTS"],
    cache: "None",
    surfaces: ["/v1/chat/completions", "/v1/messages"],
    category: "Open Weights",
  },
  {
    id: "qwen/qwen-3-max",
    name: "Qwen 3 Max",
    provider: "qwen",
    family: "Qwen",
    context: 262144,
    maxOutput: 65536,
    ttftMs: 94,
    speed: 132,
    poolIn: 0.19,
    poolOut: 0.95,
    listIn: 1.2,
    listOut: 6,
    discount: 84.2,
    nodes: 380,
    tags: ["262K", "OPEN WEIGHTS", "CACHE"],
    cache: "Sticky 15m",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Coding",
  },
  {
    id: "openai/gpt-4.1-mini",
    name: "GPT-4.1 mini",
    provider: "oi",
    family: "GPT",
    context: 1047576,
    maxOutput: 32768,
    ttftMs: 61,
    speed: 186,
    poolIn: 0.06,
    poolOut: 0.24,
    listIn: 0.4,
    listOut: 1.6,
    discount: 85,
    nodes: 1240,
    tags: ["1M", "CACHE", "VISION"],
    cache: "Sticky 1h",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Fastest TTFT",
  },
  {
    id: "openai/gpt-4o",
    name: "GPT-4o",
    provider: "oi",
    family: "GPT",
    context: 128000,
    maxOutput: 16384,
    ttftMs: 96,
    speed: 128,
    poolIn: 0.42,
    poolOut: 1.68,
    listIn: 2.5,
    listOut: 10,
    discount: 83,
    nodes: 980,
    tags: ["128K", "CACHE", "VISION", "TOOLS"],
    cache: "Sticky 1h",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Vision",
  },
  {
    id: "anthropic/claude-3.5-haiku",
    name: "the model Haiku",
    provider: "anthropic",
    family: "Claude",
    context: 200000,
    maxOutput: 8192,
    ttftMs: 74,
    speed: 152,
    poolIn: 0.16,
    poolOut: 0.8,
    listIn: 0.8,
    listOut: 4,
    discount: 80,
    nodes: 1240,
    tags: ["200K", "CACHE", "TOOLS"],
    cache: "Sticky 15m",
    surfaces: ["/v1/messages", "/v1/chat/completions"],
    category: "Fastest TTFT",
  },
  {
    id: "google/gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "google",
    family: "Gemini",
    context: 1000000,
    maxOutput: 65536,
    ttftMs: 68,
    speed: 186,
    poolIn: 0.09,
    poolOut: 0.36,
    listIn: 0.3,
    listOut: 1.2,
    discount: 70,
    nodes: 1640,
    tags: ["1M", "CACHE", "VISION"],
    cache: "Sticky 1h",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "200K+ Context",
  },
  {
    id: "deepseek/deepseek-r1",
    name: "DeepSeek R1",
    provider: "deepseek",
    family: "DeepSeek",
    context: 128000,
    maxOutput: 32768,
    ttftMs: 146,
    speed: 64,
    poolIn: 0.12,
    poolOut: 0.48,
    listIn: 0.55,
    listOut: 2.19,
    discount: 78,
    nodes: 720,
    tags: ["128K", "REASONING"],
    cache: "None",
    surfaces: ["/v1/chat/completions"],
    category: "Reasoning",
  },
  {
    id: "meta/llama-4-scout",
    name: "Llama 4 Scout",
    provider: "meta",
    family: "Llama",
    context: 1000000,
    maxOutput: 8192,
    ttftMs: 88,
    speed: 164,
    poolIn: 0.08,
    poolOut: 0.3,
    listIn: 0.25,
    listOut: 1,
    discount: 68,
    nodes: 890,
    tags: ["1M", "TOOLS"],
    cache: "None",
    surfaces: ["/v1/chat/completions"],
    category: "Open Weights",
  },
  {
    id: "mistral/mistral-small-3",
    name: "Mistral Small 3",
    provider: "mistral",
    family: "Mistral",
    context: 128000,
    maxOutput: 32768,
    ttftMs: 62,
    speed: 198,
    poolIn: 0.05,
    poolOut: 0.2,
    listIn: 0.2,
    listOut: 0.6,
    discount: 75,
    nodes: 640,
    tags: ["128K", "TOOLS"],
    cache: "None",
    surfaces: ["/v1/chat/completions"],
    category: "Fastest TTFT",
  },
  {
    id: "qwen/qwen-3-coder",
    name: "Qwen 3 Coder",
    provider: "qwen",
    family: "Qwen",
    context: 262144,
    maxOutput: 65536,
    ttftMs: 112,
    speed: 138,
    poolIn: 0.14,
    poolOut: 0.56,
    listIn: 0.6,
    listOut: 2.4,
    discount: 77,
    nodes: 410,
    tags: ["256K", "CACHE", "TOOLS"],
    cache: "Sticky 1h",
    surfaces: ["/v1/chat/completions", "/v1/responses"],
    category: "Coding",
  },
  {
    id: "xai/grok-3-mini",
    name: "Grok 3 Mini",
    provider: "xai",
    family: "Grok",
    context: 131072,
    maxOutput: 16384,
    ttftMs: 58,
    speed: 210,
    poolIn: 0.09,
    poolOut: 0.36,
    listIn: 0.3,
    listOut: 0.5,
    discount: 70,
    nodes: 520,
    tags: ["128K", "TOOLS"],
    cache: "None",
    surfaces: ["/v1/chat/completions"],
    category: "Fastest TTFT",
  },
  {
    id: "cohere/command-r-plus",
    name: "Command R+",
    provider: "cohere",
    family: "Command",
    context: 200000,
    maxOutput: 4096,
    ttftMs: 138,
    speed: 96,
    poolIn: 0.35,
    poolOut: 1.4,
    listIn: 2.5,
    listOut: 10,
    discount: 86,
    nodes: 300,
    tags: ["200K", "RAG", "TOOLS"],
    cache: "None",
    surfaces: ["/v1/chat/completions"],
    category: "200K+ Context",
  },
  {
    id: "perplexity/sonar-pro",
    name: "Sonar Pro",
    provider: "perplexity",
    family: "Sonar",
    context: 200000,
    maxOutput: 8192,
    ttftMs: 168,
    speed: 88,
    poolIn: 0.28,
    poolOut: 1.12,
    listIn: 3,
    listOut: 15,
    discount: 91,
    nodes: 240,
    tags: ["200K", "SEARCH"],
    cache: "None",
    surfaces: ["/v1/chat/completions"],
    category: "200K+ Context",
  },
];

export const models: Model[] = MODELS;

/**
 * Catalog size: how many routable model IDs the gateway indexes. The orderbook
 * lists twenty representative rows, so counts shown to users read from here.
 */
export const catalogModelCount = 154;

export const modelById: Record<string, Model> = Object.fromEntries(
  MODELS.map((model) => [model.id, model]),
);

/* ---------------------------------------------------------------------------
 * Providers
 * ------------------------------------------------------------------------ */

export const PROVIDERS: Provider[] = [
  {
    id: "oi",
    name: "OpenAI",
    poolNodes: 4120,
    medianTtftMs: 104,
    failoverRatePct: 0.04,
    healthPct: 99.99,
    status: "operational",
    spark: [108, 106, 104, 103, 105, 104, 102, 101, 104, 106, 104, 103],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    poolNodes: 3180,
    medianTtftMs: 118,
    failoverRatePct: 0.06,
    healthPct: 99.98,
    status: "operational",
    spark: [122, 120, 119, 118, 121, 120, 117, 116, 118, 119, 118, 118],
  },
  {
    id: "google",
    name: "Google Gemini",
    poolNodes: 2260,
    medianTtftMs: 132,
    failoverRatePct: 0.08,
    healthPct: 99.97,
    status: "operational",
    spark: [138, 136, 134, 133, 135, 132, 131, 133, 136, 134, 132, 132],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    poolNodes: 1840,
    medianTtftMs: 82,
    failoverRatePct: 0.02,
    healthPct: 99.99,
    status: "operational",
    spark: [86, 84, 83, 82, 84, 83, 81, 80, 82, 83, 82, 82],
  },
  {
    id: "meta",
    name: "Meta Llama",
    poolNodes: 1420,
    medianTtftMs: 96,
    failoverRatePct: 0.11,
    healthPct: 99.94,
    status: "operational",
    spark: [101, 99, 98, 96, 97, 99, 98, 95, 97, 96, 96, 96],
  },
  {
    id: "xai",
    name: "xAI Grok",
    poolNodes: 760,
    medianTtftMs: 121,
    failoverRatePct: 0.14,
    healthPct: 99.91,
    status: "operational",
    spark: [126, 124, 123, 122, 124, 121, 120, 122, 125, 123, 121, 121],
  },
  {
    id: "mistral",
    name: "Mistral",
    poolNodes: 620,
    medianTtftMs: 108,
    failoverRatePct: 0.09,
    healthPct: 99.96,
    status: "operational",
    spark: [112, 111, 109, 108, 110, 109, 107, 106, 108, 109, 108, 108],
  },
  {
    id: "cohere",
    name: "Cohere",
    poolNodes: 380,
    medianTtftMs: 142,
    failoverRatePct: 0.12,
    healthPct: 99.93,
    status: "operational",
    spark: [147, 145, 144, 143, 145, 142, 141, 143, 146, 144, 142, 142],
  },
  {
    id: "perplexity",
    name: "Perplexity",
    poolNodes: 240,
    medianTtftMs: 158,
    failoverRatePct: 0.18,
    healthPct: 99.89,
    status: "degraded",
    spark: [166, 163, 161, 159, 162, 158, 157, 160, 164, 161, 158, 158],
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    poolNodes: 980,
    medianTtftMs: 92,
    failoverRatePct: 0.05,
    healthPct: 99.98,
    status: "operational",
    spark: [98, 96, 94, 95, 93, 92, 91, 94, 93, 92, 91, 92],
  },
  {
    id: "groq",
    name: "Groq LPU",
    poolNodes: 540,
    medianTtftMs: 44,
    failoverRatePct: 0.03,
    healthPct: 99.99,
    status: "operational",
    spark: [47, 46, 45, 46, 44, 43, 45, 44, 43, 44, 45, 44],
  },
  {
    id: "together",
    name: "Together AI",
    poolNodes: 460,
    medianTtftMs: 112,
    failoverRatePct: 0.1,
    healthPct: 99.95,
    status: "operational",
    spark: [118, 116, 114, 115, 113, 112, 111, 114, 113, 112, 111, 112],
  },
];

export const providers: Provider[] = PROVIDERS;

/** Verified publisher nodes across the twelve upstream pools, derived so it cannot drift. */
export const totalPoolNodes = PROVIDERS.reduce((sum, provider) => sum + provider.poolNodes, 0);

/* ---------------------------------------------------------------------------
 * Combos
 * ------------------------------------------------------------------------ */

/** Policy columns are added after the literal so six fixtures do not repeat four identical values. */
type ComboFixture = Omit<Combo, "stickyCache" | "reasoning" | "priceCeilingMicros" | "hedgeMs">;

const COMBO_FIXTURES: ComboFixture[] = [
  {
    id: "coding-pro",
    slug: "combo/coding-pro",
    name: "Coding Pro",
    status: "active",
    description:
      "Sonnet first for tool calls and refactors, GPT-5 when the primary rate-limits, DeepSeek V4 as the cheap last resort.",
    steps: [
      {
        modelId: "anthropic/claude-3.7-sonnet",
        role: "PRIMARY",
        trigger: "Entry point",
        rate: 0.66,
        cache: "Sticky 1h",
        share: 0.86,
      },
      {
        modelId: "openai/gpt-5",
        role: "FALLBACK 1",
        trigger: "On 429, 5xx, or TTFT over 1,200ms",
        rate: 0.58,
        cache: "Sticky 1h",
        share: 0.1,
      },
      {
        modelId: "deepseek/deepseek-v4",
        role: "FALLBACK 2",
        trigger: "On timeout or provider outage",
        rate: 0.07,
        cache: "Sticky 15m",
        share: 0.04,
      },
    ],
    volumePerWeek: 12400000,
    cacheHitPct: 44.2,
    avgDiscountPct: 77.8,
    activeRequests: 38,
    avgTtftMs: 114,
  },
  {
    id: "reasoning-max",
    slug: "combo/reasoning-max",
    name: "Reasoning Max",
    status: "active",
    description:
      "Llama 4 405B carries the long-context reasoning load, with Grok 3 and o3-mini absorbing outages.",
    steps: [
      {
        modelId: "meta/llama-4-405b",
        role: "PRIMARY",
        trigger: "Entry point",
        rate: 0.47,
        cache: "None",
        share: 0.8,
      },
      {
        modelId: "xai/grok-3",
        role: "FALLBACK 1",
        trigger: "On 429 or TTFT over 900ms",
        rate: 0.71,
        cache: "Sticky 15m",
        share: 0.12,
      },
      {
        modelId: "openai/o3-mini",
        role: "FALLBACK 2",
        trigger: "On timeout or provider outage",
        rate: 0.26,
        cache: "Sticky 15m",
        share: 0.08,
      },
    ],
    volumePerWeek: 4100000,
    cacheHitPct: 18.6,
    avgDiscountPct: 74.4,
    activeRequests: 12,
    avgTtftMs: 126,
  },
  {
    id: "budget-swarm",
    slug: "combo/budget-swarm",
    name: "Budget Swarm",
    status: "active",
    description:
      "High fan-out batch work priced near zero: GPT-4.1 mini, Qwen 3 Max, then DeepSeek V4.",
    steps: [
      {
        modelId: "openai/gpt-4.1-mini",
        role: "PRIMARY",
        trigger: "Entry point",
        rate: 0.06,
        cache: "Sticky 1h",
        share: 0.7,
      },
      {
        modelId: "qwen/qwen-3-max",
        role: "FALLBACK 1",
        trigger: "On 429 or TTFT over 600ms",
        rate: 0.19,
        cache: "Sticky 15m",
        share: 0.2,
      },
      {
        modelId: "deepseek/deepseek-v4",
        role: "FALLBACK 2",
        trigger: "On timeout or provider outage",
        rate: 0.07,
        cache: "Sticky 15m",
        share: 0.1,
      },
    ],
    volumePerWeek: 29800000,
    cacheHitPct: 61.4,
    avgDiscountPct: 83.8,
    activeRequests: 96,
    avgTtftMs: 68,
  },
  {
    id: "long-context",
    slug: "combo/long-context",
    name: "Long Context",
    status: "active",
    description:
      "Gemini 2.5 Flash for the million-token window, Scout when Google throttles, Qwen 3 Coder for repository-shaped prompts.",
    steps: [
      {
        modelId: "google/gemini-2.5-flash",
        role: "PRIMARY",
        trigger: "Entry point",
        rate: 0.09,
        cache: "Sticky 1h",
        share: 0.9,
      },
      {
        modelId: "meta/llama-4-scout",
        role: "FALLBACK 1",
        trigger: "On 429 or TTFT over 900ms",
        rate: 0.08,
        cache: "None",
        share: 0.07,
      },
      {
        modelId: "qwen/qwen-3-coder",
        role: "FALLBACK 2",
        trigger: "On timeout or provider outage",
        rate: 0.14,
        cache: "Sticky 1h",
        share: 0.03,
      },
    ],
    volumePerWeek: 6800000,
    cacheHitPct: 52.4,
    avgDiscountPct: 70.1,
    activeRequests: 21,
    avgTtftMs: 71,
  },
  {
    id: "fast-chat",
    slug: "combo/fast-chat",
    name: "Fast Chat",
    status: "active",
    description:
      "Mistral Small 3 answers in under 70ms, Grok 3 Mini covers spikes, GPT-4.1 Mini absorbs the rest at the cheapest blended rate.",
    steps: [
      {
        modelId: "mistral/mistral-small-3",
        role: "PRIMARY",
        trigger: "Entry point",
        rate: 0.05,
        cache: "None",
        share: 0.88,
      },
      {
        modelId: "xai/grok-3-mini",
        role: "FALLBACK 1",
        trigger: "On 429, 5xx, or TTFT over 600ms",
        rate: 0.09,
        cache: "None",
        share: 0.09,
      },
      {
        modelId: "openai/gpt-4.1-mini",
        role: "FALLBACK 2",
        trigger: "On timeout or provider outage",
        rate: 0.06,
        cache: "None",
        share: 0.03,
      },
    ],
    volumePerWeek: 31200000,
    cacheHitPct: 8.1,
    avgDiscountPct: 74.9,
    activeRequests: 64,
    avgTtftMs: 62,
  },
  {
    id: "retrieval",
    slug: "combo/retrieval",
    name: "Retrieval",
    status: "paused",
    description:
      "Command R+ for grounded citation work, Sonar Pro when live search is required, GPT-4o as the multimodal backstop.",
    steps: [
      {
        modelId: "cohere/command-r-plus",
        role: "PRIMARY",
        trigger: "Entry point",
        rate: 0.35,
        cache: "None",
        share: 0.85,
      },
      {
        modelId: "perplexity/sonar-pro",
        role: "FALLBACK 1",
        trigger: "On 429 or an empty citation set",
        rate: 0.28,
        cache: "None",
        share: 0.11,
      },
      {
        modelId: "openai/gpt-4o",
        role: "FALLBACK 2",
        trigger: "On timeout or provider outage",
        rate: 0.42,
        cache: "Sticky 15m",
        share: 0.04,
      },
    ],
    volumePerWeek: 3400000,
    cacheHitPct: 12.6,
    avgDiscountPct: 86.4,
    activeRequests: 0,
    avgTtftMs: 140,
  },
];

export const COMBOS: Combo[] = COMBO_FIXTURES.map((combo) => ({
  ...combo,
  stickyCache: true,
  reasoning: "medium",
  priceCeilingMicros: 1_000_000,
  hedgeMs: 900,
}));

export const combos: Combo[] = COMBOS;

/* ---------------------------------------------------------------------------
 * Request traces
 * ------------------------------------------------------------------------ */

/** Ten hand-authored traces, including `req_94a2f0c`, which `traceWaterfall` describes. */
const SAMPLE_TRACES: Trace[] = [
  {
    id: "req_8f2a9c",
    time: "14:22:07",
    route: "combo/coding-pro",
    modelId: "anthropic/claude-3.7-sonnet",
    pop: "SGP-01",
    ttftMs: 114,
    tokensIn: 1240,
    tokensOut: 480,
    cost: 0.002402,
    status: "200 OK",
  },
  {
    id: "req_94a2f0c",
    time: "14:21:52",
    route: "combo/coding-pro",
    modelId: "openai/gpt-5",
    pop: "SGP-01",
    ttftMs: 118,
    tokensIn: 860,
    tokensOut: 2140,
    cost: 0.005464,
    status: "FAILOVER",
    note: "Primary returned 429 after 8.2ms",
  },
  {
    id: "req_71c3d8e",
    time: "14:21:40",
    route: "combo/budget-swarm",
    modelId: "deepseek/deepseek-v4",
    pop: "IAD-02",
    ttftMs: 82,
    tokensIn: 3180,
    tokensOut: 1240,
    cost: 0.000359,
    status: "200 OK",
  },
  {
    id: "req_2b6e51a",
    time: "14:21:18",
    route: "combo/coding-pro",
    modelId: "anthropic/claude-3.7-sonnet",
    pop: "SGP-01",
    ttftMs: 41,
    tokensIn: 5200,
    tokensOut: 900,
    cost: 0.003622,
    status: "CACHE HIT",
    note: "4,680 cached input tokens at 90 percent off",
  },
  {
    id: "req_5d07f93",
    time: "14:20:56",
    route: "direct",
    modelId: "google/gemini-2.5-pro",
    pop: "LON-01",
    ttftMs: 132,
    tokensIn: 410,
    tokensOut: 180,
    cost: 0.000536,
    status: "200 OK",
  },
  {
    id: "req_a83f12b",
    time: "14:20:31",
    route: "combo/reasoning-max",
    modelId: "openai/o3-mini",
    pop: "FRA-01",
    ttftMs: 168,
    tokensIn: 2400,
    tokensOut: 3600,
    cost: 0.004368,
    status: "200 OK",
  },
  {
    id: "req_6c9e4d7",
    time: "14:20:09",
    route: "direct",
    modelId: "meta/llama-4-405b",
    pop: "TYO-01",
    ttftMs: 0,
    tokensIn: 1800,
    tokensOut: 0,
    cost: 0,
    status: "BLOCKED",
    note: "PII guardrail matched an account number",
  },
  {
    id: "req_e0147b5",
    time: "14:19:47",
    route: "combo/budget-swarm",
    modelId: "openai/gpt-4.1-mini",
    pop: "SGP-01",
    ttftMs: 61,
    tokensIn: 7400,
    tokensOut: 2100,
    cost: 0.000948,
    status: "200 OK",
  },
  {
    id: "req_37fa8c2",
    time: "14:19:22",
    route: "direct",
    modelId: "xai/grok-3",
    pop: "IAD-02",
    ttftMs: 121,
    tokensIn: 960,
    tokensOut: 1480,
    cost: 0.005936,
    status: "200 OK",
  },
  {
    id: "req_c58b60f",
    time: "14:18:58",
    route: "combo/reasoning-max",
    modelId: "meta/llama-4-405b",
    pop: "LON-01",
    ttftMs: 206,
    tokensIn: 1800,
    tokensOut: 640,
    cost: 0.002017,
    status: "FAILOVER",
    note: "Hedged request fired at 900ms",
  },
];

/*
 * Deterministic filler so the trace table, the status filters and the CSV export carry real
 * volume. A fixed seed keeps every render identical, server and client.
 */
const TRACE_POPS = [
  "SGP-01", "IAD-02", "LON-01", "FRA-01", "TYO-01", "SFO-01",
  "AMS-01", "SYD-01", "GRU-01", "DXB-01", "BOM-01", "LAX-01",
];
// Combo routes come from the combos themselves, so a new combo is routable in the log at once.
const TRACE_ROUTES = [...COMBOS.map((combo) => combo.slug), "direct", "direct"];
const FAILOVER_NOTES = [
  "Primary returned 429 after 8.2ms",
  "Primary returned 502 after 41ms",
  "Hedged request fired at 900ms",
  "Node dropped the stream at 1.4s",
];
const BLOCKED_NOTES = [
  "PII guardrail matched an account number",
  "Prompt guardrail matched a credential pattern",
  "Budget cap reached for this key",
];

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTraceHistory(count: number): Trace[] {
  const random = seeded(0x9e3779b9);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const pick = <T,>(items: readonly T[]): T => items[int(0, items.length - 1)]!;
  const ids = new Set(SAMPLE_TRACES.map((trace) => trace.id));
  const rows: Trace[] = [];
  // Continues the sample rows, which end at 14:18:58, walking backwards in time.
  let seconds = 14 * 3600 + 18 * 60 + 40;

  for (let index = 0; index < count; index += 1) {
    seconds -= int(25, 95);
    const model = pick(MODELS);
    const roll = random();
    const status: TraceStatus =
      roll < 0.7 ? "200 OK" : roll < 0.83 ? "CACHE HIT" : roll < 0.95 ? "FAILOVER" : "BLOCKED";

    let id = `req_${int(0x1000000, 0xfffffff).toString(16)}`;
    while (ids.has(id)) id = `req_${int(0x1000000, 0xfffffff).toString(16)}`;
    ids.add(id);

    const tokensIn = int(200, 9000);
    const tokensOut = status === "BLOCKED" ? 0 : int(120, 4000);
    const cachedIn = status === "CACHE HIT" ? Math.round(tokensIn * 0.9) : 0;
    // Cached input bills at 10 percent, matching the 90 percent cache discount the UI claims.
    const billedIn = tokensIn - cachedIn + cachedIn * 0.1;
    const cost =
      status === "BLOCKED"
        ? 0
        : Math.round(
            ((billedIn / 1_000_000) * model.poolIn + (tokensOut / 1_000_000) * model.poolOut) *
              1_000_000,
          ) / 1_000_000;

    const note =
      status === "CACHE HIT"
        ? `${String(cachedIn).replace(/\B(?=(\d{3})+(?!\d))/g, ",")} cached input tokens at 90 percent off`
        : status === "FAILOVER"
          ? pick(FAILOVER_NOTES)
          : status === "BLOCKED"
            ? pick(BLOCKED_NOTES)
            : undefined;

    const hh = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
    const ss = String(seconds % 60).padStart(2, "0");

    rows.push({
      id,
      time: `${hh}:${mm}:${ss}`,
      route: pick(TRACE_ROUTES),
      modelId: model.id,
      pop: pick(TRACE_POPS),
      ttftMs: status === "BLOCKED" ? 0 : int(38, 240),
      tokensIn,
      tokensOut,
      cost,
      status,
      ...(note ? { note } : {}),
    });
  }

  return rows;
}

export const TRACES: Trace[] = [...SAMPLE_TRACES, ...buildTraceHistory(150)];

export const traces: Trace[] = TRACES;

/* ---------------------------------------------------------------------------
 * Wallet
 * ------------------------------------------------------------------------ */

export const balanceUsd = 48.72;
export const starterGrantUsd = 2;
export const monthlyPlanUsd = 0;
export const spend30dUsd = 412.86;
export const savedLifetimeUsd = 1382.2;
export const savedLifetimePct = 77;

/** 48.72 at the Claude pool input rate of 0.66 per 1M tokens. */
export const claudeTokensUnlocked = 73800000;

/*
 * Sixty days of deterministic ledger history, so the wallet carries a real statement rather than
 * ten rows. Simulated forward in time from the starter grant, then reversed for newest-first
 * display; the final settlement is solved so the head balance equals `balanceUsd`.
 */
const LEDGER_RAILS = ["USDC", "USDC BASE", "USDC SOL"];

function buildLedger(days: number, targetHead: number): LedgerRow[] {
  const random = seeded(0x51ed270b);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const pick = <T,>(items: readonly T[]): T => items[int(0, items.length - 1)]!;
  const hash = (length: number) =>
    Array.from({ length }, () => "0123456789abcdef"[int(0, 15)]).join("");

  type Draft = { type: LedgerType; tokens: number; amount: number; day: number; hour: number; minute: number };
  const drafts: Draft[] = [
    { type: "STARTER CREDIT", tokens: 0, amount: 2, day: 0, hour: 9, minute: 41 },
  ];

  // Simulated forward: settle daily, top up whenever the balance would fall under five dollars.
  let balance = 2;
  for (let day = 1; day < days; day += 1) {
    const hour = int(0, 23);
    const minute = int(0, 59);
    const cost = Math.round((2.5 + random() * 7) * 100) / 100;
    if (balance - cost < 5) {
      drafts.push({ type: "DEPOSIT", tokens: 0, amount: 100, day, hour: 0, minute: 0 });
      balance += 100;
    }
    drafts.push({ type: "USAGE SETTLEMENT", tokens: int(1_200_000, 9_400_000), amount: -cost, day, hour, minute });
    balance = Math.round((balance - cost) * 100) / 100;
  }

  // The newest settlement absorbs the difference so the head balance is exact.
  const headDraft = drafts[drafts.length - 1]!;
  if (headDraft.type === "USAGE SETTLEMENT") {
    const before = Math.round((balance - headDraft.amount) * 100) / 100;
    const cost = Math.round((before - targetHead) * 100) / 100;
    if (cost > 0.5) {
      headDraft.amount = -cost;
    } else {
      drafts.splice(drafts.length - 1, 0, {
        type: "DEPOSIT",
        tokens: 0,
        amount: 100,
        day: headDraft.day,
        hour: 0,
        minute: 0,
      });
      headDraft.amount = -Math.round((before + 100 - targetHead) * 100) / 100;
    }
  }

  drafts.sort((a, b) => a.day - b.day || a.hour - b.hour || a.minute - b.minute);

  let running = 0;
  const rows: LedgerRow[] = drafts.map((draft, index) => {
    running = Math.round((running + draft.amount) * 100) / 100;
    const date = new Date(Date.UTC(2026, 8, 29 + draft.day, draft.hour, draft.minute));
    const stamp = `${date.toISOString().slice(0, 10)} ${String(draft.hour).padStart(2, "0")}:${String(draft.minute).padStart(2, "0")}`;

    return {
      id: `led_${(0x2000 + index).toString(16)}`,
      date: stamp,
      type: draft.type,
      rail: draft.type === "STARTER CREDIT" ? "GRANT" : pick(LEDGER_RAILS),
      reference: draft.type === "STARTER CREDIT" ? "grant_signup" : `${draft.type === "DEPOSIT" ? "dep" : "set"}_${hash(6)}`,
      txHash: draft.type === "STARTER CREDIT" ? "grant_7f2a9c41" : draft.type === "DEPOSIT" ? `0x${hash(48)}` : hash(48),
      tokens: draft.tokens,
      amount: draft.amount,
      balanceAfter: running,
    };
  });

  return rows.reverse();
}

export const LEDGER: LedgerRow[] = buildLedger(60, balanceUsd);

export const ledger: LedgerRow[] = LEDGER;

/* ---------------------------------------------------------------------------
 * Publisher nodes
 * ------------------------------------------------------------------------ */

const HAND_NODES: PublisherNode[] = [
  {
    id: "node-anth-sgp-01",
    alias: "node-anth-sgp-01",
    region: "Singapore",
    pop: "SGP-01",
    models: ["claude-3.7-sonnet"],
    rate: 0.59,
    ttftMs: 112,
    earned24h: 14.2,
    healthPct: 99.9,
    active: true,
  },
  {
    id: "node-oai-iad-02",
    alias: "node-oai-iad-02",
    region: "Ashburn",
    pop: "IAD-02",
    models: ["gpt-5", "gpt-4.1-mini"],
    rate: 0.52,
    ttftMs: 131,
    earned24h: 11.85,
    healthPct: 99.8,
    active: true,
  },
  {
    id: "vllm-h100-fra-04",
    alias: "vllm-h100-fra-04",
    region: "Frankfurt",
    pop: "FRA-01",
    models: ["deepseek-v4"],
    rate: 0.06,
    ttftMs: 76,
    earned24h: 8.4,
    healthPct: 99.6,
    active: true,
  },
  {
    id: "node-gem-lon-03",
    alias: "node-gem-lon-03",
    region: "London",
    pop: "LON-01",
    models: ["gemini-2.5-pro"],
    rate: 0.27,
    ttftMs: 128,
    earned24h: 9.62,
    healthPct: 99.7,
    active: true,
  },
  {
    id: "node-meta-tyo-05",
    alias: "node-meta-tyo-05",
    region: "Tokyo",
    pop: "TYO-01",
    models: ["llama-4-405b"],
    rate: 0.44,
    ttftMs: 94,
    earned24h: 7.44,
    healthPct: 99.4,
    active: true,
  },
  {
    id: "node-mis-sfo-06",
    alias: "node-mis-sfo-06",
    region: "San Francisco",
    pop: "SFO-01",
    models: ["mistral-large-2", "qwen-3-max"],
    rate: 0.4,
    ttftMs: 102,
    earned24h: 5.18,
    healthPct: 99.2,
    active: false,
  },
];

/*
 * Capacity machines beyond the six hand-written rows. Derived from their index so the publisher
 * dashboard, its charts and the settlement figures stay identical on every render.
 */
const NODE_SPEC = [
  { pop: "SFO-01", region: "San Francisco", prefix: "node-gem", models: ["gemini-2.5-flash"] },
  { pop: "IAD-02", region: "Ashburn", prefix: "vllm-h100", models: ["llama-4-scout"] },
  { pop: "LON-01", region: "London", prefix: "node-anth", models: ["claude-3.5-haiku"] },
  { pop: "FRA-01", region: "Frankfurt", prefix: "node-ds", models: ["deepseek-r1"] },
  { pop: "SGP-01", region: "Singapore", prefix: "node-mis", models: ["mistral-small-3"] },
  { pop: "TYO-01", region: "Tokyo", prefix: "node-oai", models: ["gpt-4o"] },
  { pop: "AMS-01", region: "Amsterdam", prefix: "node-anth", models: ["claude-3.7-sonnet"] },
  { pop: "AMS-01", region: "Amsterdam", prefix: "node-qwen", models: ["qwen-3-coder"] },
  { pop: "SYD-01", region: "Sydney", prefix: "node-gem", models: ["gemini-2.5-pro"] },
  { pop: "SYD-01", region: "Sydney", prefix: "vllm-h100", models: ["llama-4-405b"] },
  { pop: "GRU-01", region: "Sao Paulo", prefix: "node-oai", models: ["gpt-4.1-mini"] },
  { pop: "GRU-01", region: "Sao Paulo", prefix: "node-mis", models: ["mistral-large-2"] },
  { pop: "DXB-01", region: "Dubai", prefix: "node-xai", models: ["grok-3-mini"] },
  { pop: "DXB-01", region: "Dubai", prefix: "node-ds", models: ["deepseek-v4"] },
  { pop: "BOM-01", region: "Mumbai", prefix: "node-qwen", models: ["qwen-3-max"] },
  { pop: "BOM-01", region: "Mumbai", prefix: "node-cohere", models: ["command-r-plus"] },
  { pop: "LAX-01", region: "Los Angeles", prefix: "node-anth", models: ["claude-3.5-haiku"] },
  { pop: "LAX-01", region: "Los Angeles", prefix: "node-gem", models: ["gemini-2.5-flash"] },
];

export const NODES: PublisherNode[] = [
  ...HAND_NODES,
  ...NODE_SPEC.map((spec, index) => {
    const id = `${spec.prefix}-${spec.pop.slice(0, 3).toLowerCase()}-${String(index + 7).padStart(2, "0")}`;
    return {
      id,
      alias: id,
      region: spec.region,
      pop: spec.pop,
      models: spec.models,
      rate: Math.round((0.05 + ((index * 37) % 90) / 100) * 100) / 100,
      ttftMs: 58 + ((index * 13) % 90),
      earned24h: Math.round((3.2 + ((index * 29) % 120) / 10) * 100) / 100,
      healthPct: Math.round((99 + ((index * 7) % 10) / 10) * 10) / 10,
      active: index % 7 !== 5,
    };
  }),
];

export const nodes: PublisherNode[] = NODES;

export const publisherKpi = {
  unclaimedUsd: 412.85,
  routed30d: 920400000,
  healthScore: 99.4,
  payoutWallet: "8xP2rK9tV4mQ7sL1nB6cH3dF8gJ0wZ5aU2eI9fLm",
  cadence: "Daily Auto-Sweep",
  pricingMode: "Auto-Match Market Clearing Rate",
  floorPct: 75,
};

/* ---------------------------------------------------------------------------
 * Edge PoPs
 * ------------------------------------------------------------------------ */

function uptimeBars(seed: number, dips: Record<number, number>): number[] {
  const out: number[] = [];
  let state = seed;
  for (let i = 0; i < 90; i += 1) {
    state = (state * 1103515245 + 12345) % 2147483648;
    const noise = (state / 2147483648) * 0.0009;
    const dip = dips[i] ?? 0;
    const value = Math.max(0, Math.min(1, 1 - noise - dip));
    out.push(Number(value.toFixed(5)));
  }
  return out;
}

export const POPS: Pop[] = [
  {
    code: "SFO-01",
    city: "San Francisco",
    region: "us-west",
    p99Ms: 3.4,
    uptimePct: 99.999,
    uptime90: uptimeBars(1207, { 31: 0.0012 }),
  },
  {
    code: "IAD-02",
    city: "Ashburn",
    region: "us-east",
    p99Ms: 3.2,
    uptimePct: 99.998,
    uptime90: uptimeBars(3391, {}),
  },
  {
    code: "LON-01",
    city: "London",
    region: "eu-west",
    p99Ms: 3.8,
    uptimePct: 99.997,
    uptime90: uptimeBars(5527, { 58: 0.0009 }),
  },
  {
    code: "FRA-01",
    city: "Frankfurt",
    region: "eu-central",
    p99Ms: 3.9,
    uptimePct: 99.999,
    uptime90: uptimeBars(7717, {}),
  },
  {
    code: "SGP-01",
    city: "Singapore",
    region: "ap-southeast",
    p99Ms: 3.6,
    uptimePct: 99.998,
    uptime90: uptimeBars(9043, { 12: 0.0011 }),
  },
  {
    code: "TYO-01",
    city: "Tokyo",
    region: "ap-northeast",
    p99Ms: 4.1,
    uptimePct: 99.996,
    uptime90: uptimeBars(11833, { 74: 0.0014 }),
  },
  {
    code: "AMS-01",
    city: "Amsterdam",
    region: "eu-west",
    p99Ms: 3.5,
    uptimePct: 99.999,
    uptime90: uptimeBars(13907, {}),
  },
  {
    code: "SYD-01",
    city: "Sydney",
    region: "ap-southeast",
    p99Ms: 4.3,
    uptimePct: 99.997,
    uptime90: uptimeBars(15971, { 44: 0.001 }),
  },
  {
    code: "GRU-01",
    city: "Sao Paulo",
    region: "sa-east",
    p99Ms: 4.6,
    uptimePct: 99.995,
    uptime90: uptimeBars(18041, { 63: 0.0016 }),
  },
  {
    code: "DXB-01",
    city: "Dubai",
    region: "me-central",
    p99Ms: 4.2,
    uptimePct: 99.996,
    uptime90: uptimeBars(20113, { 21: 0.0013 }),
  },
  {
    code: "BOM-01",
    city: "Mumbai",
    region: "ap-south",
    p99Ms: 4.4,
    uptimePct: 99.997,
    uptime90: uptimeBars(22189, { 78: 0.0008 }),
  },
  {
    code: "LAX-01",
    city: "Los Angeles",
    region: "us-west",
    p99Ms: 3.3,
    uptimePct: 99.999,
    uptime90: uptimeBars(24251, {}),
  },
];

export const pops: Pop[] = POPS;

export const statusHeadline = {
  operationalPops: POPS.length,
  uptime90dPct: 99.999,
  globalP99Ms: 3.8,
  activePoolNodes: 14820,
  attestationHash: "9f4a81c0b7d3e26a45c8f19b0d72e4a6c3b85f0149e7d2b6a8c05f3e17d94b28",
  lastVerified: "2 seconds ago",
};

export const STATUS_REGIONS: StatusRegion[] = [
  {
    pop: "SFO-01",
    city: "San Francisco",
    uptimePct: 99.999,
    poolNodes: 2410,
    medianTtftMs: 106,
    p99Ms: 3.4,
    spark: [109, 107, 106, 105, 107, 106, 104, 105, 108, 106, 106, 106],
  },
  {
    pop: "IAD-02",
    city: "Ashburn",
    uptimePct: 99.998,
    poolNodes: 3180,
    medianTtftMs: 101,
    p99Ms: 3.2,
    spark: [104, 103, 102, 101, 103, 102, 100, 101, 103, 102, 101, 101],
  },
  {
    pop: "LON-01",
    city: "London",
    uptimePct: 99.997,
    poolNodes: 2260,
    medianTtftMs: 118,
    p99Ms: 3.8,
    spark: [121, 120, 119, 118, 120, 119, 117, 118, 120, 119, 118, 118],
  },
  {
    pop: "FRA-01",
    city: "Frankfurt",
    uptimePct: 99.999,
    poolNodes: 2140,
    medianTtftMs: 121,
    p99Ms: 3.9,
    spark: [124, 123, 122, 121, 123, 122, 120, 121, 123, 122, 121, 121],
  },
  {
    pop: "SGP-01",
    city: "Singapore",
    uptimePct: 99.998,
    poolNodes: 2790,
    medianTtftMs: 112,
    p99Ms: 3.6,
    spark: [115, 114, 113, 112, 114, 113, 111, 112, 114, 113, 112, 112],
  },
  {
    pop: "TYO-01",
    city: "Tokyo",
    uptimePct: 99.996,
    poolNodes: 2040,
    medianTtftMs: 128,
    p99Ms: 4.1,
    spark: [131, 130, 129, 128, 130, 129, 127, 128, 131, 129, 128, 128],
  },
  {
    pop: "AMS-01",
    city: "Amsterdam",
    uptimePct: 99.999,
    poolNodes: 1980,
    medianTtftMs: 98,
    p99Ms: 3.5,
    spark: [101, 100, 99, 98, 100, 99, 98, 99, 100, 98, 98, 98],
  },
  {
    pop: "SYD-01",
    city: "Sydney",
    uptimePct: 99.997,
    poolNodes: 1460,
    medianTtftMs: 121,
    p99Ms: 4.3,
    spark: [126, 124, 123, 122, 124, 121, 120, 122, 125, 122, 121, 121],
  },
  {
    pop: "GRU-01",
    city: "Sao Paulo",
    uptimePct: 99.995,
    poolNodes: 1120,
    medianTtftMs: 134,
    p99Ms: 4.6,
    spark: [139, 137, 136, 135, 137, 134, 133, 136, 138, 135, 134, 134],
  },
  {
    pop: "DXB-01",
    city: "Dubai",
    uptimePct: 99.996,
    poolNodes: 1280,
    medianTtftMs: 118,
    p99Ms: 4.2,
    spark: [123, 121, 120, 119, 121, 118, 117, 120, 122, 119, 118, 118],
  },
  {
    pop: "BOM-01",
    city: "Mumbai",
    uptimePct: 99.997,
    poolNodes: 1540,
    medianTtftMs: 124,
    p99Ms: 4.4,
    spark: [129, 127, 126, 125, 127, 124, 123, 126, 128, 125, 124, 124],
  },
  {
    pop: "LAX-01",
    city: "Los Angeles",
    uptimePct: 99.999,
    poolNodes: 2210,
    medianTtftMs: 103,
    p99Ms: 3.3,
    spark: [106, 105, 104, 103, 105, 103, 102, 104, 106, 104, 103, 103],
  },
];

export const statusRegions: StatusRegion[] = STATUS_REGIONS;

export const POLICY_ROWS: PolicyRow[] = [
  {
    id: "pol_zdr",
    name: "Zero data retention",
    scope: "All routes",
    action: "Purge prompt and completion bodies from volatile RAM on completion",
    status: "enforced",
    detail: "Attested per request by the edge proxy",
  },
  {
    id: "pol_pii",
    name: "PII redaction",
    scope: "combo/* and direct",
    action: "Mask account numbers, emails, and card patterns before forwarding",
    status: "enforced",
    detail: "Blocks the request when a match cannot be masked",
  },
  {
    id: "pol_schema",
    name: "JSON schema mode",
    scope: "direct models",
    action: "Reject responses that fail the supplied schema",
    status: "available",
    detail: "Off by default, enable per request with response_format",
  },
  {
    id: "pol_inject",
    name: "Prompt injection screen",
    scope: "All routes",
    action: "Block and log instruction-override patterns in tool output",
    status: "enforced",
    detail: "Adds 1.4ms to the guardrail stage",
  },
  {
    id: "pol_cap",
    name: "Per-key spend cap",
    scope: "sk-cg-*",
    action: "Block requests once the key reaches its hard cap",
    status: "enforced",
    detail: "Checked before dispatch, no partial charge",
  },
  {
    id: "pol_cache_affinity",
    name: "Sticky cache affinity",
    scope: "combo/*",
    action: "Pin the prompt prefix to the node holding its KV cache",
    status: "enforced",
    detail: "Falls back to cold prefill when the pinned node drains",
  },
  {
    id: "pol_budget",
    name: "Per-key budget cap",
    scope: "sk-cg-*",
    action: "Reject requests after the soft cap, hard stop at 100 percent",
    status: "available",
    detail: "Off unless the key declares a cap",
  },
  {
    id: "pol_residency",
    name: "EU data residency",
    scope: "eu-* PoPs",
    action: "Keep EU traffic inside Amsterdam, London and Frankfurt",
    status: "enforced",
    detail: "Attested by the edge routing table",
  },
  {
    id: "pol_retry",
    name: "Idempotent retries",
    scope: "All routes",
    action: "Replay a safe POST once on an upstream 502",
    status: "enforced",
    detail: "Only before the first streamed token leaves the edge",
  },
  {
    id: "pol_abuse",
    name: "Abuse classifier",
    scope: "All routes",
    action: "Score prompts for abuse before forwarding",
    status: "enforced",
    detail: "Threshold 0.82, reviewed weekly",
  },
  {
    id: "pol_output_secrets",
    name: "Output secret scan",
    scope: "direct models",
    action: "Scan completions for credentials before returning them",
    status: "available",
    detail: "Adds about 4ms to p99 when enabled",
  },
  {
    id: "pol_tools",
    name: "Tool allowlist",
    scope: "combo/*",
    action: "Reject tool calls outside the declared set",
    status: "enforced",
    detail: "Declared per request in tools[]",
  },
];

export const policyRows: PolicyRow[] = POLICY_ROWS;

export const traceWaterfall: TraceWaterfall = {
  id: "req_94a2f0c",
  statusLabel: "FAILOVER RECOVERED",
  totalMs: 770.1,
  stages: [
    {
      label: "TLS and anycast ingress",
      detail: "SGP-01",
      ms: 2.1,
    },
    {
      label: "Guardrail and PII scan",
      detail: "Rust edge proxy",
      ms: 1.4,
    },
    {
      label: "Primary attempt",
      detail: "Claude 3.7 Sonnet returned 429",
      ms: 8.2,
      dashed: true,
    },
    {
      label: "Failover dispatch",
      detail: "GPT-5 pool node #412",
      ms: 118.4,
    },
    {
      label: "Stream completion",
      detail: "2,140 output tokens",
      ms: 640,
    },
  ],
  tokens: {
    input: 860,
    cached: 0,
    output: 2140,
    listCost: 0.02355,
    actualCost: 0.005464,
    savedPct: 76.8,
  },
  attestation:
    "Zero data retention active. Prompt and completion bodies were purged from volatile RAM at 14:21:53.",
};

/* ---------------------------------------------------------------------------
 * API keys
 * ------------------------------------------------------------------------ */

export const KEY_ROWS: ApiKeyRow[] = [
  {
    id: "key_prod",
    name: "Production Coding Agent",
    prefix: "sk-cg-8a4e...b1e7",
    allowedRoutes: ["combo/coding-pro", "combo/reasoning-max"],
    spend: 186.42,
    cap: 500,
    lastUsed: "4s ago",
    zeroRetention: true,
    createdAt: "2026-08-14",
  },
  {
    id: "key_cli",
    name: "Claude Code CLI Local",
    prefix: "sk-cg-3f91...09c2",
    allowedRoutes: ["All models"],
    spend: 84.1,
    cap: 150,
    lastUsed: "2m ago",
    zeroRetention: true,
    createdAt: "2026-09-02",
  },
  {
    id: "key_ci",
    name: "CI/CD PR Reviewer",
    prefix: "sk-cg-7d12...aa40",
    allowedRoutes: ["combo/budget-swarm"],
    spend: 121.28,
    cap: 250,
    lastUsed: "18m ago",
    zeroRetention: true,
    createdAt: "2026-09-19",
  },
  {
    id: "key_notebook",
    name: "Staging Notebook",
    prefix: "sk-cg-2b6c...5d19",
    allowedRoutes: ["All models"],
    spend: 21.06,
    cap: 50,
    lastUsed: "3h ago",
    zeroRetention: false,
    createdAt: "2026-10-27",
  },
  {
    id: "key_agents",
    name: "Agent Fleet (12 bots)",
    prefix: "sk-cg-9e21...4f0a",
    allowedRoutes: ["combo/coding-pro", "combo/fast-chat"],
    spend: 42.18,
    cap: 120,
    lastUsed: "12s ago",
    zeroRetention: true,
    createdAt: "2026-10-11",
  },
  {
    id: "key_batch",
    name: "Nightly Batch Summaries",
    prefix: "sk-cg-1c77...8d3b",
    allowedRoutes: ["combo/long-context"],
    spend: 66.4,
    cap: 200,
    lastUsed: "9h ago",
    zeroRetention: true,
    createdAt: "2026-09-19",
  },
  {
    id: "key_rag",
    name: "Docs RAG Service",
    prefix: "sk-cg-5a08...e6c1",
    allowedRoutes: ["combo/retrieval", "All models"],
    spend: 31.72,
    cap: 100,
    lastUsed: "1m ago",
    zeroRetention: false,
    createdAt: "2026-10-02",
  },
  {
    id: "key_mobile",
    name: "Mobile Assistant (beta)",
    prefix: "sk-cg-0b6d...2a94",
    allowedRoutes: ["All models"],
    spend: 12.85,
    cap: 75,
    lastUsed: "38s ago",
    zeroRetention: true,
    createdAt: "2026-10-24",
  },
  {
    id: "key_eval",
    name: "Eval Harness",
    prefix: "sk-cg-4f39...c7b2",
    allowedRoutes: ["combo/reasoning-max", "All models"],
    spend: 28.9,
    cap: 80,
    lastUsed: "3h ago",
    zeroRetention: false,
    createdAt: "2026-11-05",
  },
  {
    id: "key_demo",
    name: "Public Demo Sandbox",
    prefix: "sk-cg-6d10...9e58",
    allowedRoutes: ["combo/fast-chat"],
    spend: 4.36,
    cap: 20,
    lastUsed: "6m ago",
    zeroRetention: true,
    createdAt: "2026-11-17",
  },
];

export const keyRows: ApiKeyRow[] = KEY_ROWS;

/** Sum of the four key spends, matching the wallet 30-day figure. */
export const keysSpendTotal = KEY_ROWS.reduce((sum, key) => sum + key.spend, 0);

/* ---------------------------------------------------------------------------
 * Docs navigation
 * ------------------------------------------------------------------------ */

export const DOCS_NAV: DocsNavGroup[] = [
  {
    title: "Getting started",
    items: [
      { label: "Quickstart", href: "/docs#quickstart" },
      { label: "Authentication", href: "/docs#authentication" },
      { label: "Pay-as-you-go billing", href: "/docs#billing" },
    ],
  },
  {
    title: "API surfaces",
    items: [
      { label: "/v1/chat/completions", href: "/docs#surface-chat", mono: true },
      { label: "/v1/messages", href: "/docs#surface-messages", mono: true },
      { label: "/v1/responses", href: "/docs#surface-responses", mono: true },
    ],
  },
  {
    title: "Routing and optimization",
    items: [
      { label: "Server-side combos", href: "/docs#combos" },
      { label: "Sticky prompt caching", href: "/docs#caching" },
      { label: "Auto-failover and hedging", href: "/docs#failover" },
    ],
  },
  {
    title: "Coding agents",
    items: [
      { label: "Claude Code setup", href: "/docs#agent-claude-code" },
      { label: "Cursor and Cline", href: "/docs#agent-cursor" },
      { label: "Pi and Aider", href: "/docs#agent-aider" },
    ],
  },
];

export const docsNav: DocsNavGroup[] = DOCS_NAV;

export const docsSurfaces = [
  {
    path: "/v1/chat/completions",
    streaming: true,
    toolCalls: true,
    stickyCache: true,
    thinkingClamp: true,
  },
  {
    path: "/v1/messages",
    streaming: true,
    toolCalls: true,
    stickyCache: true,
    thinkingClamp: false,
  },
  {
    path: "/v1/responses",
    streaming: true,
    toolCalls: true,
    stickyCache: true,
    thinkingClamp: true,
  },
];

/* ---------------------------------------------------------------------------
 * Playground presets
 * ------------------------------------------------------------------------ */

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: "code-refactor",
    name: "Code refactor",
    prompt:
      "Refactor the retry helper in src/http.ts so backoff caps at 8s and the abort signal propagates. Keep the public signature.",
    systemPrompt:
      "You are a senior TypeScript reviewer. Return a unified diff, then one paragraph on the risk you introduced.",
    responses: [
      {
        modelId: "anthropic/claude-3.7-sonnet",
        label: "Claude 3.7 Sonnet",
        language: "ts",
        body: `export async function retry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const maxDelay = opts.maxDelay ?? 8_000;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn(opts.signal);
    } catch (error) {
      const delay = Math.min(maxDelay, 250 * 2 ** attempt);
      await sleep(delay, opts.signal);
      if (attempt >= (opts.attempts ?? 4)) throw error;
    }
  }
}`,
      },
      {
        modelId: "deepseek/deepseek-v4",
        label: "DeepSeek V4",
        language: "ts",
        body: `export const retry = async <T>(fn: Fn<T>, o: Opts = {}) => {
  const cap = o.maxDelay ?? 8000;
  let n = 0;
  for (;;) {
    try { return await fn(o.signal) }
    catch (e) {
      if (n++ >= (o.attempts ?? 4)) throw e
      await sleep(Math.min(cap, 250 << n), o.signal)
    }
  }
}`,
      },
    ],
    metrics: {
      ttftMs: 114,
      speed: 112,
      tokensIn: 1240,
      tokensOut: 480,
      cost: 0.002402,
      savedPct: 78,
    },
  },
  {
    id: "filing-summary",
    name: "Q4 filing summary",
    prompt:
      "Summarize this Q4 10-Q into six board-level bullets and flag any covenant risk in the debt note.",
    systemPrompt:
      "You are an equity analyst. Quote figures exactly as filed. Never estimate a number that is not in the text.",
    responses: [
      {
        modelId: "google/gemini-2.5-pro",
        label: "Gemini 2.5 Pro",
        language: "md",
        body: `- Revenue 412.6M, up 18.4 percent year over year.
- Gross margin 71.2 percent, down 90 bps on GPU leases.
- Operating cash flow 96.3M, free cash flow 41.8M.
- Deferred revenue 88.1M, up 22 percent.
- Net leverage 2.4x, inside the 3.0x covenant.
- Covenant risk: leverage tested quarterly, headroom 0.6x.`,
      },
      {
        modelId: "openai/gpt-5",
        label: "GPT-5",
        language: "md",
        body: `1. Revenue 412.6M, plus 18.4 percent.
2. Gross margin 71.2 percent, minus 90 bps.
3. Operating cash flow 96.3M.
4. Free cash flow 41.8M after 54.5M capex.
5. Deferred revenue 88.1M, plus 22 percent.
6. Covenant: 2.4x net leverage against a 3.0x limit. Watch the 0.6x headroom if GPU leases renew at spot.`,
      },
    ],
    metrics: {
      ttftMs: 132,
      speed: 96,
      tokensIn: 41800,
      tokensOut: 320,
      cost: 0.0129,
      savedPct: 76.8,
    },
  },
  {
    id: "sql-optimize",
    name: "Postgres SQL optimize",
    prompt:
      "This query takes 4.2s over 80M rows. Rewrite it and name the exact index to add.",
    systemPrompt:
      "You are a Postgres performance engineer. Prefer partial indexes and avoid rewriting the schema.",
    responses: [
      {
        modelId: "openai/o3-mini",
        label: "o3-mini",
        language: "sql",
        body: `CREATE INDEX CONCURRENTLY idx_orders_tenant_created
  ON orders (tenant_id, created_at DESC)
  WHERE status = 'settled';

SELECT id, total_cents
FROM orders
WHERE tenant_id = $1
  AND status = 'settled'
  AND created_at >= now() - interval '30 days'
ORDER BY created_at DESC
LIMIT 200;`,
      },
      {
        modelId: "deepseek/deepseek-v4",
        label: "DeepSeek V4",
        language: "sql",
        body: `-- partial index keeps it under 12M rows
CREATE INDEX idx_orders_settled
  ON orders (tenant_id, created_at DESC)
  WHERE status = 'settled';

SELECT id, total_cents FROM orders
WHERE tenant_id = $1 AND status = 'settled'
  AND created_at >= now() - interval '30 days'
ORDER BY created_at DESC LIMIT 200;`,
      },
    ],
    metrics: {
      ttftMs: 168,
      speed: 78,
      tokensIn: 2400,
      tokensOut: 3600,
      cost: 0.004368,
      savedPct: 76.4,
    },
  },
  {
    id: "multi-region-failover",
    name: "Multi-region failover",
    prompt:
      "Design a failover policy for a three-step combo across SGP, IAD, and FRA with a 900ms hedge and a 1.00 dollar price ceiling.",
    systemPrompt:
      "You are a reliability engineer. State thresholds in milliseconds and name the metric that triggers each step.",
    responses: [
      {
        modelId: "anthropic/claude-3.7-sonnet",
        label: "Claude 3.7 Sonnet",
        language: "json",
        body: `{
  "steps": [
    { "pop": "SGP-01", "role": "PRIMARY", "hedgeMs": 900 },
    { "pop": "IAD-02", "role": "FALLBACK 1", "on": ["429", "5xx"] },
    { "pop": "FRA-01", "role": "FALLBACK 2", "on": ["timeout"] }
  ],
  "ceilingUsdPerMInput": 1.0,
  "stickyCacheMinutes": 60
}`,
      },
      {
        modelId: "qwen/qwen-3-max",
        label: "Qwen 3 Max",
        language: "json",
        body: `{
  "hedge": { "afterMs": 900, "to": "IAD-02" },
  "chain": ["SGP-01", "IAD-02", "FRA-01"],
  "triggers": { "rateLimit": 429, "server": "5xx", "timeoutMs": 1200 },
  "maxPricePerMInput": 1.0
}`,
      },
    ],
    metrics: {
      ttftMs: 118,
      speed: 108,
      tokensIn: 960,
      tokensOut: 720,
      cost: 0.0019,
      savedPct: 77.9,
    },
  },
];

export const playgroundPresets: PlaygroundPreset[] = PLAYGROUND_PRESETS;

/* ---------------------------------------------------------------------------
 * FAQ
 * ------------------------------------------------------------------------ */

export const FAQS: Faq[] = [
  {
    id: "faq-billing",
    question: "How is a request billed when a combo fails over?",
    answer:
      "You pay for the attempt that produced the completion, not for the failed hop. The failed attempt is recorded in the trace with its own latency and a zero charge, so the invoice line matches the request you actually received.",
    defaultOpen: true,
  },
  {
    id: "faq-cache",
    question: "What counts as a sticky cache hit?",
    answer:
      "A hit happens when a follow-up turn lands on the same publisher node within the cache window and the provider returns a cache read. Input tokens served from cache are charged at 10 percent of the pool input rate, which is why the hit rate moves your bill more than the model choice does.",
    defaultOpen: false,
  },
  {
    id: "faq-credit",
    question: "Do credits expire, and is there a monthly minimum?",
    answer:
      "Credits never expire and there is no monthly plan. You top up once, the balance is drawn down per token, and the only recurring charge is an optional auto-reload you set yourself.",
    defaultOpen: false,
  },
  {
    id: "faq-retention",
    question: "What happens to my prompt after the response completes?",
    answer:
      "Prompt and completion bodies are held in volatile RAM only for the duration of the request, then zeroed. Request metadata (tokens, latency, cost, status) is retained so your ledger and traces stay accurate. A key with zero retention enforced never writes bodies to disk.",
    defaultOpen: false,
  },
  {
    id: "faq-publisher",
    question: "How do publishers get paid, and when?",
    answer:
      "Publishers are paid in USDC per routed token at the clearing rate their nodes accepted. Settlement runs daily by default, weekly or manual on request, and every payout links to the on-chain transaction in the publisher console.",
    defaultOpen: false,
  },
  {
    id: "faq-price",
    question: "Why is the pool rate lower than the provider list price?",
    answer:
      "Publishers contribute unused committed capacity and self-hosted GPUs, so the clearing rate reflects supply rather than list pricing. Rates clear at roughly 74 to 85 percent below list across the current orderbook, and the price ceiling on a combo lets you reject any node that clears above your threshold.",
    defaultOpen: false,
  },
];

export const faqs: Faq[] = FAQS;

/* ---------------------------------------------------------------------------
 * Chart series
 *
 * 24 hourly points. tokenSeries sums to 18.4M, revenueSeries sums to 32.39
 * (18.4M at the 1.76 blended pool rate), and the list equivalent is 140.83,
 * which leaves 108.44 saved, the 77 percent figure on the dashboard.
 * ------------------------------------------------------------------------ */

export const hourlyLabels: string[] = Array.from({ length: 24 }, (_, i) => {
  const hour = String(i).padStart(2, "0");
  return `${hour}:00`;
});

export const tokenSeries: number[] = [
  481000, 392000, 348000, 308000, 280000, 271000, 313000, 465000, 715000, 916000,
  1042000, 1096000, 1054000, 1009000, 1105000, 1196000, 1270000, 1222000, 1124000,
  991000, 867000, 755000, 640000, 540000,
];

export const revenueSeries: number[] = [
  0.85, 0.69, 0.61, 0.54, 0.49, 0.48, 0.55, 0.82, 1.26, 1.61, 1.83, 1.93, 1.86,
  1.78, 1.94, 2.1, 2.24, 2.15, 1.98, 1.74, 1.53, 1.33, 1.13, 0.95,
];

export const latencySeries: number[] = [
  115, 111, 107, 104, 102, 100, 101, 105, 111, 117, 124, 129, 132, 130, 126, 122,
  119, 117, 115, 113, 112, 111, 110, 109,
];

/** 14 day publisher payout series, tokens routed and USDC settled. */
export const publisherEarnings = [
  { label: "13", tokens: 27400000, usd: 13.9 },
  { label: "14", tokens: 25100000, usd: 12.8 },
  { label: "15", tokens: 22800000, usd: 11.6 },
  { label: "16", tokens: 19400000, usd: 9.9 },
  { label: "17", tokens: 21600000, usd: 11.1 },
  { label: "18", tokens: 26300000, usd: 13.4 },
  { label: "19", tokens: 30800000, usd: 15.7 },
  { label: "20", tokens: 33900000, usd: 17.2 },
  { label: "21", tokens: 32600000, usd: 16.6 },
  { label: "22", tokens: 35400000, usd: 18.1 },
  { label: "23", tokens: 37100000, usd: 18.9 },
  { label: "24", tokens: 38200000, usd: 19.4 },
  { label: "25", tokens: 36100000, usd: 18.4 },
  { label: "26", tokens: 34500000, usd: 17.6 },
];

export const dashboardKpi = {
  availableCreditUsd: 48.72,
  volume24h: 18400000,
  volumeDeltaPct: 24.2,
  saved24hUsd: 108.44,
  savedPct: 77,
  p99EdgeMs: 3.6,
  cacheHitPct: 41.8,
  listSpend24hUsd: 140.83,
  spend24hUsd: 32.39,
  medianTtftMs: 114,
  activeCombos: 3,
};
