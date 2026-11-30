import { open } from "@/lib/crypto";
import type {
  Announcement,
  ApiKeyRow,
  AuditLogRow,
  Combo,
  ComboStep,
  ConsoleUserRow,
  EgressIpView,
  LedgerRow,
  Model,
  PolicyRow,
  Pop,
  Provider,
  PublisherNode,
  StatusRegion,
  TicketMessageRow,
  TicketRow,
  Trace,
} from "@/lib/data";
import {
  announcements,
  apiKeys,
  auditLogs,
  comboSteps,
  combos,
  consoleUsers,
  egressIps,
  ledgerEntries,
  models,
  policyRows,
  pops,
  providers,
  publisherNodes,
  statusRegions,
  ticketMessages,
  tickets,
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
    ...(combo.userId !== undefined ? { userId: combo.userId } : {}),
    ...(combo.isSystem !== undefined ? { isSystem: combo.isSystem } : {}),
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
    ...(row.userId !== null ? { userId: row.userId } : {}),
    isSystem: row.isSystem,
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
    ...(trace.userId !== undefined ? { userId: trace.userId } : {}),
    ...(trace.egressIpId !== undefined ? { egressIpId: trace.egressIpId } : {}),
    ...(trace.egressIpLabel !== undefined ? { egressIpLabel: trace.egressIpLabel } : {}),
    ...(trace.accountLabel !== undefined ? { accountLabel: trace.accountLabel } : {}),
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
    ...(row.userId !== null ? { userId: row.userId } : {}),
    ...(row.egressIpId !== null ? { egressIpId: row.egressIpId } : {}),
    ...(row.egressIpLabel !== null ? { egressIpLabel: row.egressIpLabel } : {}),
    ...(row.accountLabel !== null ? { accountLabel: row.accountLabel } : {}),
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
    ...(entry.userId !== undefined ? { userId: entry.userId } : {}),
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
    ...(row.userId !== null ? { userId: row.userId } : {}),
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
    ...(key.userId !== undefined ? { userId: key.userId } : {}),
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
    ...(row.userId !== null ? { userId: row.userId } : {}),
  };
}

export function toConsoleUser(row: typeof consoleUsers.$inferSelect): ConsoleUserRow {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === "admin" ? "admin" : "user",
    status: row.status === "suspended" ? "suspended" : "active",
    createdAt: row.createdAt,
    lastLoginAt: row.lastLoginAt,
  };
}

export function maskProxyUrl(sealedValue: string | null): string | null {
  if (!sealedValue) return null;
  let plain: string;
  try {
    plain = open(sealedValue);
  } catch {
    return "enc:v1:...(sealed)";
  }
  if (!plain) return null;
  try {
    const url = new URL(plain);
    const hasAuth = Boolean(url.username || url.password);
    return `${url.protocol}//${hasAuth ? "***@" : ""}${url.host}`;
  } catch {
    if (plain.length <= 12) return "••••";
    return `${plain.slice(0, 6)}...${plain.slice(-4)}`;
  }
}

export function toEgressIpView(
  row: typeof egressIps.$inferSelect,
  assignedAccountCount = 0,
): EgressIpView {
  return {
    id: row.id,
    label: row.label,
    ipAddress: row.ipAddress,
    region: row.region,
    mode: row.mode,
    hasProxyUrl: Boolean(row.proxyUrlSealed),
    maskedProxyUrl: maskProxyUrl(row.proxyUrlSealed),
    maxAccountsGlobal: row.maxAccountsGlobal,
    enabled: row.enabled,
    healthStatus: row.healthStatus,
    lastLatencyMs: row.lastLatencyMs,
    lastCheckedAt: row.lastCheckedAt,
    notes: row.notes,
    createdAt: row.createdAt,
    assignedAccountCount,
  };
}

export function toTicket(
  row: typeof tickets.$inferSelect,
  extra?: {
    userEmail?: string;
    userName?: string;
    assignedAdminEmail?: string | null;
    messageCount?: number;
  },
): TicketRow {
  return {
    id: row.id,
    ticketNumber: row.ticketNumber,
    userId: row.userId,
    ...(extra?.userEmail !== undefined ? { userEmail: extra.userEmail } : {}),
    ...(extra?.userName !== undefined ? { userName: extra.userName } : {}),
    subject: row.subject,
    category: row.category,
    priority: row.priority,
    status: row.status,
    assignedAdminId: row.assignedAdminId,
    ...(extra?.assignedAdminEmail !== undefined
      ? { assignedAdminEmail: extra.assignedAdminEmail }
      : {}),
    relatedTraceId: row.relatedTraceId,
    relatedProviderId: row.relatedProviderId,
    slaDueAt: row.slaDueAt.toISOString(),
    firstResponseAt: row.firstResponseAt ? row.firstResponseAt.toISOString() : null,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(extra?.messageCount !== undefined ? { messageCount: extra.messageCount } : {}),
  };
}

export function toTicketMessage(
  row: typeof ticketMessages.$inferSelect,
  extra?: {
    authorEmail?: string;
    authorName?: string;
  },
): TicketMessageRow {
  return {
    id: row.id,
    ticketId: row.ticketId,
    authorId: row.authorId,
    authorRole: row.authorRole === "admin" ? "admin" : "user",
    ...(extra?.authorEmail !== undefined ? { authorEmail: extra.authorEmail } : {}),
    ...(extra?.authorName !== undefined ? { authorName: extra.authorName } : {}),
    body: row.body,
    isInternal: row.isInternal,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAuditLog(row: typeof auditLogs.$inferSelect): AuditLogRow {
  return {
    id: row.id,
    actorUserId: row.actorUserId,
    actorEmail: row.actorEmail,
    actorRole: row.actorRole === "admin" ? "admin" : "user",
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    detail: row.detail ?? {},
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAnnouncement(row: typeof announcements.$inferSelect): Announcement {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    tone: row.tone,
    href: row.href,
    linkLabel: row.linkLabel,
    priority: row.priority,
    active: row.active,
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
