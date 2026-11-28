import type {
  ApiKeyRow,
  Combo,
  ComboStep,
  LedgerRow,
  Model,
  PolicyRow,
  Pop,
  Provider,
  PublisherNode,
  StatusRegion,
  Trace,
} from "@/lib/data";
import {
  apiKeys,
  comboSteps,
  combos,
  ledgerEntries,
  models,
  policyRows,
  pops,
  providers,
  publisherNodes,
  statusRegions,
  traces,
} from "./schema";

const MICROS = 1_000_000;
const toMicros = (rate: number) => Math.round(rate * MICROS);
const fromMicros = (micros: number) => micros / MICROS;

export function toModelRow(model: Model): typeof models.$inferInsert {
  return {
    id: model.id,
    name: model.name,
    provider: model.provider,
    family: model.family,
    contextWindow: model.context,
    maxOutput: model.maxOutput,
    ttftMs: model.ttftMs,
    speed: model.speed,
    poolInMicros: toMicros(model.poolIn),
    poolOutMicros: toMicros(model.poolOut),
    listInMicros: toMicros(model.listIn),
    listOutMicros: toMicros(model.listOut),
    discountPct: model.discount,
    nodes: model.nodes,
    tags: model.tags,
    cache: model.cache,
    surfaces: model.surfaces,
    category: model.category,
  };
}

export function toModel(row: typeof models.$inferSelect): Model {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    family: row.family,
    context: row.contextWindow,
    maxOutput: row.maxOutput,
    ttftMs: row.ttftMs,
    speed: row.speed,
    poolIn: fromMicros(row.poolInMicros),
    poolOut: fromMicros(row.poolOutMicros),
    listIn: fromMicros(row.listInMicros),
    listOut: fromMicros(row.listOutMicros),
    discount: row.discountPct,
    nodes: row.nodes,
    tags: row.tags,
    cache: row.cache,
    surfaces: row.surfaces,
    category: row.category,
  };
}

export function toProviderRow(provider: Provider): typeof providers.$inferInsert {
  return {
    id: provider.id,
    name: provider.name,
    poolNodes: provider.poolNodes,
    medianTtftMs: provider.medianTtftMs,
    failoverRatePct: provider.failoverRatePct,
    healthPct: provider.healthPct,
    status: provider.status,
    spark: provider.spark,
  };
}

export function toProvider(row: typeof providers.$inferSelect): Provider {
  return {
    id: row.id,
    name: row.name,
    poolNodes: row.poolNodes,
    medianTtftMs: row.medianTtftMs,
    failoverRatePct: row.failoverRatePct,
    healthPct: row.healthPct,
    status: row.status,
    spark: row.spark,
  };
}

export function toComboRow(combo: Combo): typeof combos.$inferInsert {
  return {
    id: combo.id,
    slug: combo.slug,
    name: combo.name,
    status: combo.status,
    description: combo.description,
    volumePerWeek: combo.volumePerWeek,
    cacheHitPct: combo.cacheHitPct,
    avgDiscountPct: combo.avgDiscountPct,
    activeRequests: combo.activeRequests,
    avgTtftMs: combo.avgTtftMs,
    stickyCache: combo.stickyCache,
    reasoning: combo.reasoning,
    priceCeilingMicros: combo.priceCeilingMicros,
    hedgeMs: combo.hedgeMs,
  };
}

export function toCombo(row: typeof combos.$inferSelect, steps: ComboStep[]): Combo {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    description: row.description,
    steps,
    volumePerWeek: row.volumePerWeek,
    cacheHitPct: row.cacheHitPct,
    avgDiscountPct: row.avgDiscountPct,
    activeRequests: row.activeRequests,
    avgTtftMs: row.avgTtftMs,
    stickyCache: row.stickyCache,
    reasoning: row.reasoning,
    priceCeilingMicros: row.priceCeilingMicros,
    hedgeMs: row.hedgeMs,
  };
}

export function toComboStepRow(
  comboId: string,
  position: number,
  step: ComboStep,
): typeof comboSteps.$inferInsert {
  return {
    comboId,
    position,
    modelId: step.modelId,
    role: step.role,
    trigger: step.trigger,
    rateMicros: toMicros(step.rate),
    cache: step.cache,
    share: step.share,
  };
}

/** Read side of `combo_steps`; callers must order rows by `position` before mapping. */
export function toComboStep(row: typeof comboSteps.$inferSelect): ComboStep {
  return {
    modelId: row.modelId,
    role: row.role,
    trigger: row.trigger,
    rate: fromMicros(row.rateMicros),
    cache: row.cache,
    share: row.share,
  };
}

/** Fixture traces carry a clock label only; anchor it to the same day the ledger starts. */
const TRACE_BASE_DAY = "2026-09-29";

export function toTraceRow(trace: Trace): typeof traces.$inferInsert {
  return {
    id: trace.id,
    time: trace.time,
    recordedAt: new Date(`${TRACE_BASE_DAY}T${trace.time}Z`),
    route: trace.route,
    modelId: trace.modelId,
    pop: trace.pop,
    ttftMs: trace.ttftMs,
    tokensIn: trace.tokensIn,
    tokensOut: trace.tokensOut,
    costMicros: toMicros(trace.cost),
    status: trace.status,
    reasoningTokens: trace.reasoningTokens ?? 0,
    askPct: trace.askPct ?? null,
    note: trace.note ?? null,
  };
}

export function toTrace(row: typeof traces.$inferSelect): Trace {
  return {
    id: row.id,
    time: row.time,
    route: row.route,
    modelId: row.modelId,
    pop: row.pop,
    ttftMs: row.ttftMs,
    tokensIn: row.tokensIn,
    tokensOut: row.tokensOut,
    cost: fromMicros(row.costMicros),
    status: row.status,
    ...(row.reasoningTokens === 0 ? {} : { reasoningTokens: row.reasoningTokens }),
    ...(row.askPct === null ? {} : { askPct: row.askPct }),
    note: row.note ?? undefined,
  };
}

export function toLedgerRow(entry: LedgerRow): typeof ledgerEntries.$inferInsert {
  return {
    id: entry.id,
    date: entry.date,
    // Anchor the display date to an instant so the ordering column is deterministic across seeds.
    recordedAt: new Date(`${entry.date.slice(0, 10)}T${entry.date.slice(11, 16) || "00:00"}Z`),
    type: entry.type,
    rail: entry.rail,
    reference: entry.reference,
    txHash: entry.txHash,
    tokens: entry.tokens,
    amountMicros: toMicros(entry.amount),
    balanceAfterMicros: toMicros(entry.balanceAfter),
  };
}

export function toLedger(row: typeof ledgerEntries.$inferSelect): LedgerRow {
  return {
    id: row.id,
    date: row.date,
    type: row.type,
    rail: row.rail,
    reference: row.reference,
    txHash: row.txHash,
    tokens: row.tokens,
    amount: fromMicros(row.amountMicros),
    balanceAfter: fromMicros(row.balanceAfterMicros),
  };
}

export function toNodeRow(node: PublisherNode): typeof publisherNodes.$inferInsert {
  return {
    id: node.id,
    alias: node.alias,
    region: node.region,
    pop: node.pop,
    models: node.models,
    rateMicros: toMicros(node.rate),
    ttftMs: node.ttftMs,
    earned24hMicros: toMicros(node.earned24h),
    healthPct: node.healthPct,
    active: node.active,
  };
}

export function toNode(row: typeof publisherNodes.$inferSelect): PublisherNode {
  return {
    id: row.id,
    alias: row.alias,
    region: row.region,
    pop: row.pop,
    models: row.models,
    rate: fromMicros(row.rateMicros),
    ttftMs: row.ttftMs,
    earned24h: fromMicros(row.earned24hMicros),
    healthPct: row.healthPct,
    active: row.active,
  };
}

export function toPopRow(pop: Pop): typeof pops.$inferInsert {
  return {
    code: pop.code,
    city: pop.city,
    region: pop.region,
    p99Ms: pop.p99Ms,
    uptimePct: pop.uptimePct,
    uptime90: pop.uptime90,
  };
}

export function toPop(row: typeof pops.$inferSelect): Pop {
  return {
    code: row.code,
    city: row.city,
    region: row.region,
    p99Ms: row.p99Ms,
    uptimePct: row.uptimePct,
    uptime90: row.uptime90,
  };
}

export function toStatusRegionRow(region: StatusRegion): typeof statusRegions.$inferInsert {
  return {
    pop: region.pop,
    city: region.city,
    uptimePct: region.uptimePct,
    poolNodes: region.poolNodes,
    medianTtftMs: region.medianTtftMs,
    p99Ms: region.p99Ms,
    spark: region.spark,
  };
}

export function toStatusRegion(row: typeof statusRegions.$inferSelect): StatusRegion {
  return {
    pop: row.pop,
    city: row.city,
    uptimePct: row.uptimePct,
    poolNodes: row.poolNodes,
    medianTtftMs: row.medianTtftMs,
    p99Ms: row.p99Ms,
    spark: row.spark,
  };
}

export function toPolicyRow(policy: PolicyRow): typeof policyRows.$inferInsert {
  return {
    id: policy.id,
    name: policy.name,
    scope: policy.scope,
    action: policy.action,
    status: policy.status,
    detail: policy.detail,
  };
}

export function toPolicy(row: typeof policyRows.$inferSelect): PolicyRow {
  return {
    id: row.id,
    name: row.name,
    scope: row.scope,
    action: row.action,
    status: row.status,
    detail: row.detail,
  };
}

export function toKeyRow(key: ApiKeyRow): typeof apiKeys.$inferInsert {
  return {
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    keyHash: null,
    allowedRoutes: key.allowedRoutes,
    spendMicros: toMicros(key.spend),
    capMicros: toMicros(key.cap),
    lastUsed: key.lastUsed,
    zeroRetention: key.zeroRetention,
    createdAt: key.createdAt,
  };
}

export function toKey(row: typeof apiKeys.$inferSelect): ApiKeyRow {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    allowedRoutes: row.allowedRoutes,
    spend: fromMicros(row.spendMicros),
    cap: fromMicros(row.capMicros),
    lastUsed: row.lastUsed,
    zeroRetention: row.zeroRetention,
    createdAt: row.createdAt,
  };
}
