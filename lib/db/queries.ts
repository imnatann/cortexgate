import { and, asc, desc, eq, ilike, inArray, isNotNull, lt, or, sql, type SQL } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { invalidateGatewayCaches } from "@/lib/cache";
import { isAnnouncementLive } from "@/lib/announcements";
import { assertDatabaseMatchesEnv, getRuntimeEnv } from "@/lib/env";
import { recordLatency } from "@/lib/observability";

export const CONSOLE_CACHE_TAG = "console-data";
const CONSOLE_ROWS_LIMIT = 200;

export function invalidateConsoleCache(scope?: "keys" | "catalog" | "providers"): void {
  invalidateGatewayCaches(scope);
  try {
    revalidateTag(CONSOLE_CACHE_TAG, { expire: 0 });
  } catch {
    /* ignore outside Next.js runtime */
  }
}
import {
  ANNOUNCEMENTS,
  COMBOS,
  KEY_ROWS,
  LEDGER,
  MODELS,
  NODES,
  POLICY_ROWS,
  POPS,
  PROVIDERS,
  STATUS_REGIONS,
  TRACES,
  type Announcement,
  type ApiKeyRow,
  type AuditLogRow,
  type Combo,
  type ComboStep,
  type ConsoleUserRow,
  type EgressIpView,
  type LedgerRow,
  type Model,
  type PolicyRow,
  type Pop,
  type Provider,
  type PublisherNode,
  type StatusRegion,
  type TicketMessageRow,
  type TicketPriority,
  type TicketRow,
  type TicketStatus,
  type Trace,
  type UserRole,
} from "@/lib/data";
import {
  toAnnouncement,
  toAuditLog,
  toCombo,
  toComboStep,
  toConsoleUser,
  toEgressIpView,
  toKey,
  toLedger,
  toModel,
  toNode,
  toPolicy,
  toPop,
  toProvider,
  toStatusRegion,
  toTicket,
  toTicketMessage,
  toTrace,
} from "./map";
import * as schema from "./schema";

export interface EdgeBadge {
  pop: string;
  ms: number;
}

export interface ConsoleData {
  models: Model[];
  providers: Provider[];
  source: "database" | "fixtures";
  /** Ledger head, so the sidebar and the wallet page cannot disagree. */
  balance: number;
  /** Nearest edge PoP, shown in the console chrome. */
  edgeBadge: EdgeBadge;
  combos: Combo[];
  traces: Trace[];
  ledger: LedgerRow[];
  nodes: PublisherNode[];
  pops: Pop[];
  statusRegions: StatusRegion[];
  policyRows: PolicyRow[];
  apiKeys: ApiKeyRow[];
}

type Db = NodePgDatabase<typeof schema> & { $client: Pool };

// undefined = not yet resolved, null = no DATABASE_URL. Nothing connects until a query runs.
let client: Db | null | undefined;
let replicaClient: Db | null | undefined;

export function getDb(): Db | null {
  if (client !== undefined) return client;
  const url = process.env.DATABASE_URL;
  if (!url) {
    client = null;
    return client;
  }
  const verdict = assertDatabaseMatchesEnv(url, getRuntimeEnv());
  if (!verdict.ok) {
    throw new Error(verdict.reason);
  }
  client = drizzle({
    client: new Pool({
      connectionString: url,
      max: 16,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    }),
    schema,
  });
  return client;
}

/**
 * Returns the configured read-replica connection when `DATABASE_REPLICA_URL` is set,
 * otherwise reuses the primary DB pool for zero-config single-node operation.
 */
export function getReadDb(): Db | null {
  if (replicaClient !== undefined) return replicaClient;
  const replicaUrl = process.env.DATABASE_REPLICA_URL;
  if (!replicaUrl) {
    replicaClient = getDb();
    return replicaClient;
  }
  const verdict = assertDatabaseMatchesEnv(replicaUrl, getRuntimeEnv());
  if (!verdict.ok) {
    throw new Error(verdict.reason);
  }
  replicaClient = drizzle({
    client: new Pool({
      connectionString: replicaUrl,
      max: 16,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    }),
    schema,
  });
  return replicaClient;
}

const FIXTURES: ConsoleData = {
  balance: LEDGER[0]?.balanceAfter ?? 0,
  edgeBadge: {
    pop: (POPS.find((pop) => pop.code === "SGP-01") ?? POPS[0])?.code ?? "",
    ms: (POPS.find((pop) => pop.code === "SGP-01") ?? POPS[0])?.p99Ms ?? 0,
  },
  models: MODELS,
  providers: PROVIDERS,
  combos: COMBOS,
  traces: TRACES,
  ledger: LEDGER,
  nodes: NODES,
  pops: POPS,
  statusRegions: STATUS_REGIONS,
  policyRows: POLICY_ROWS,
  apiKeys: KEY_ROWS,
  source: "fixtures",
};

export interface ConsoleViewer {
  userId: string;
  role: UserRole;
}

/**
 * Every table the console renders, in one round trip set. Cached per request so a page and its
 * children share a single load. When `viewer` is provided, bypasses `unstable_cache` and applies
 * strict tenant scoping so users never observe another tenant's rows. Without `DATABASE_URL` the
 * fixtures are returned as-is; a configured-but-unreachable database throws rather than silently
 * serving stale fixtures.
 */
const loadConsoleDataCached = unstable_cache(
  async (): Promise<ConsoleData> => loadConsoleDataUncached(),
  ["cortexgate-console-data"],
  {
    tags: [CONSOLE_CACHE_TAG],
    revalidate: 60,
  },
);

const getConsoleDataByScope = cache(
  async (userId: string | undefined, role: UserRole | undefined): Promise<ConsoleData> => {
    const viewer = userId && role ? { userId, role } : undefined;
    if (viewer) {
      return loadConsoleDataUncached(viewer);
    }
    try {
      return await loadConsoleDataCached();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        message.includes("incrementalCache missing") ||
        message.includes("static generation store missing")
      ) {
        return loadConsoleDataUncached();
      }
      throw error;
    }
  },
);

export async function getConsoleData(viewer?: ConsoleViewer): Promise<ConsoleData> {
  return getConsoleDataByScope(viewer?.userId, viewer?.role);
}

async function loadConsoleDataUncached(viewer?: ConsoleViewer): Promise<ConsoleData> {
  const db = getReadDb() ?? getDb();
  if (!db) return FIXTURES;

  const isTenantScoped = viewer?.role === "user";
  const comboFilter = isTenantScoped
    ? or(eq(schema.combos.userId, viewer.userId), eq(schema.combos.isSystem, true))
    : undefined;

  const startedAt = performance.now();
  const [modelRows, providerRows, comboRows, stepRows, traceRows, ledgerRows, nodeRows, popRows, regionRows, policyResult, keyRows] =
    await Promise.all([
      db.select().from(schema.models).orderBy(asc(schema.models.poolInMicros)),
      db.select().from(schema.providers).orderBy(asc(schema.providers.id)),
      comboFilter
        ? db.select().from(schema.combos).where(comboFilter).orderBy(asc(schema.combos.id))
        : db.select().from(schema.combos).orderBy(asc(schema.combos.id)),
      comboFilter
        ? db
            .select()
            .from(schema.comboSteps)
            .where(
              inArray(
                schema.comboSteps.comboId,
                db.select({ id: schema.combos.id }).from(schema.combos).where(comboFilter),
              ),
            )
            .orderBy(asc(schema.comboSteps.comboId), asc(schema.comboSteps.position))
        : db
            .select()
            .from(schema.comboSteps)
            .orderBy(asc(schema.comboSteps.comboId), asc(schema.comboSteps.position)),
      isTenantScoped
        ? db
            .select()
            .from(schema.traces)
            .where(eq(schema.traces.userId, viewer.userId))
            .orderBy(desc(schema.traces.recordedAt), desc(schema.traces.id))
            .limit(CONSOLE_ROWS_LIMIT)
        : db
            .select()
            .from(schema.traces)
            .orderBy(desc(schema.traces.recordedAt), desc(schema.traces.id))
            .limit(CONSOLE_ROWS_LIMIT),
      // Bounded read avoids scanning unbounded append-only tables into SSR memory.
      isTenantScoped
        ? db
            .select()
            .from(schema.ledgerEntries)
            .where(eq(schema.ledgerEntries.userId, viewer.userId))
            .orderBy(desc(schema.ledgerEntries.recordedAt), desc(schema.ledgerEntries.id))
            .limit(CONSOLE_ROWS_LIMIT)
        : db
            .select()
            .from(schema.ledgerEntries)
            .orderBy(desc(schema.ledgerEntries.recordedAt), desc(schema.ledgerEntries.id))
            .limit(CONSOLE_ROWS_LIMIT),
      db.select().from(schema.publisherNodes).orderBy(asc(schema.publisherNodes.id)),
      db.select().from(schema.pops).orderBy(asc(schema.pops.code)),
      db.select().from(schema.statusRegions).orderBy(asc(schema.statusRegions.pop)),
      db.select().from(schema.policyRows).orderBy(asc(schema.policyRows.id)),
      isTenantScoped
        ? db
            .select()
            .from(schema.apiKeys)
            .where(eq(schema.apiKeys.userId, viewer.userId))
            .orderBy(asc(schema.apiKeys.id))
        : db.select().from(schema.apiKeys).orderBy(asc(schema.apiKeys.id)),
    ]);
  recordLatency("db_query_ms", performance.now() - startedAt);

  const stepsByCombo = new Map<string, ComboStep[]>();
  for (const row of stepRows) {
    const steps = stepsByCombo.get(row.comboId) ?? [];
    steps.push(toComboStep(row));
    stepsByCombo.set(row.comboId, steps);
  }

  const pops = popRows.map(toPop);
  const ledger = ledgerRows.map(toLedger);
  const edgePop = pops.find((pop) => pop.code === "SGP-01") ?? pops[0];

  return {
    balance: ledger[0]?.balanceAfter ?? 0,
    edgeBadge: { pop: edgePop?.code ?? "", ms: edgePop?.p99Ms ?? 0 },
    models: modelRows.map(toModel),
    providers: providerRows.map(toProvider),
    combos: comboRows.map((row) => toCombo(row, stepsByCombo.get(row.id) ?? [])),
    traces: traceRows.map(toTrace),
    ledger,
    nodes: nodeRows.map(toNode),
    pops,
    statusRegions: regionRows.map(toStatusRegion),
    policyRows: policyResult.map(toPolicy),
    apiKeys: keyRows.map(toKey),
    source: "database",
  };
}

export interface TracesPageCursor {
  recordedAt: string;
  id: string;
}

export interface TracesPageQuery {
  limit?: number;
  cursor?: TracesPageCursor | null;
  status?: string;
  pop?: string;
  modelId?: string;
  userId?: string;
}

/**
 * Keyset-paginated read against the configured read replica (or primary),
 * backed by `traces_recorded_at_idx`, `traces_status_recorded_idx`, and `traces_pop_recorded_idx`.
 */
export async function queryTracesCursor(
  options: TracesPageQuery = {},
): Promise<{ items: Trace[]; nextCursor: TracesPageCursor | null }> {
  const limit = Math.min(200, Math.max(1, Math.floor(options.limit ?? 50)));
  const db = getReadDb() ?? getDb();
  if (!db) {
    const filtered = TRACES.filter((row) => {
      if (options.status && options.status !== "All" && row.status !== options.status) return false;
      if (options.pop && options.pop !== "all" && row.pop !== options.pop) return false;
      if (options.modelId && options.modelId !== "all" && row.modelId !== options.modelId) return false;
      return true;
    });
    return { items: filtered.slice(0, limit), nextCursor: null };
  }

  const startedAt = performance.now();
  const conditions: SQL[] = [];
  if (options.userId) {
    conditions.push(eq(schema.traces.userId, options.userId));
  }
  if (options.status && options.status !== "All") {
    conditions.push(eq(schema.traces.status, options.status as Trace["status"]));
  }
  if (options.pop && options.pop !== "all") {
    conditions.push(eq(schema.traces.pop, options.pop));
  }
  if (options.modelId && options.modelId !== "all") {
    conditions.push(eq(schema.traces.modelId, options.modelId));
  }
  if (options.cursor) {
    const cursorDate = new Date(options.cursor.recordedAt);
    if (!Number.isNaN(cursorDate.getTime())) {
      const keyset = or(
        lt(schema.traces.recordedAt, cursorDate),
        and(eq(schema.traces.recordedAt, cursorDate), lt(schema.traces.id, options.cursor.id)),
      );
      if (keyset) conditions.push(keyset);
    }
  }

  const base = db
    .select()
    .from(schema.traces)
    .orderBy(desc(schema.traces.recordedAt), desc(schema.traces.id))
    .limit(limit + 1);

  const rows =
    conditions.length > 0 ? await base.where(and(...conditions)) : await base;
  recordLatency("db_query_ms", performance.now() - startedAt);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const lastRow = pageRows.at(-1);

  return {
    items: pageRows.map(toTrace),
    nextCursor:
      hasMore && lastRow
        ? { recordedAt: lastRow.recordedAt.toISOString(), id: lastRow.id }
        : null,
  };
}

export interface TicketListFilters {
  status?: TicketStatus | "all";
  priority?: TicketPriority | "all";
  search?: string;
  limit?: number;
}

/** Lists support tickets visible to the viewer (tenant-scoped for `user`, global for `admin`). */
export async function listTicketsForViewer(
  viewer: ConsoleViewer,
  filters: TicketListFilters = {},
): Promise<TicketRow[]> {
  const db = getReadDb() ?? getDb();
  if (!db) return [];

  const limit = Math.min(200, Math.max(1, Math.floor(filters.limit ?? 100)));
  const conditions: SQL[] = [];
  if (viewer.role !== "admin") {
    conditions.push(eq(schema.tickets.userId, viewer.userId));
  }
  if (filters.status && filters.status !== "all") {
    conditions.push(eq(schema.tickets.status, filters.status));
  }
  if (filters.priority && filters.priority !== "all") {
    conditions.push(eq(schema.tickets.priority, filters.priority));
  }
  const search = filters.search?.trim();
  if (search) {
    const pattern = `%${search}%`;
    const match = or(
      ilike(schema.tickets.subject, pattern),
      ilike(schema.tickets.ticketNumber, pattern),
    );
    if (match) conditions.push(match);
  }

  const base = db
    .select()
    .from(schema.tickets)
    .orderBy(desc(schema.tickets.updatedAt), desc(schema.tickets.createdAt))
    .limit(limit);
  const ticketRows = conditions.length > 0 ? await base.where(and(...conditions)) : await base;
  if (ticketRows.length === 0) return [];

  const userIds = Array.from(
    new Set(
      ticketRows.flatMap((row) =>
        row.assignedAdminId ? [row.userId, row.assignedAdminId] : [row.userId],
      ),
    ),
  );
  const ticketIds = ticketRows.map((row) => row.id);

  const [userRows, countRows] = await Promise.all([
    db
      .select({
        id: schema.consoleUsers.id,
        email: schema.consoleUsers.email,
        name: schema.consoleUsers.name,
      })
      .from(schema.consoleUsers)
      .where(inArray(schema.consoleUsers.id, userIds)),
    db
      .select({
        ticketId: schema.ticketMessages.ticketId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.ticketMessages)
      .where(
        viewer.role === "admin"
          ? inArray(schema.ticketMessages.ticketId, ticketIds)
          : and(
              inArray(schema.ticketMessages.ticketId, ticketIds),
              eq(schema.ticketMessages.isInternal, false),
            ),
      )
      .groupBy(schema.ticketMessages.ticketId),
  ]);

  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const countMap = new Map(countRows.map((c) => [c.ticketId, Number(c.count)]));

  return ticketRows.map((row) => {
    const owner = userMap.get(row.userId);
    const admin = row.assignedAdminId ? userMap.get(row.assignedAdminId) : undefined;
    return toTicket(row, {
      userEmail: owner?.email,
      userName: owner?.name,
      assignedAdminEmail: admin?.email ?? null,
      messageCount: countMap.get(row.id) ?? 0,
    });
  });
}

/** Loads a single ticket and its message thread, enforcing tenant ownership and internal note privacy. */
export async function getTicketThread(
  ticketId: string,
  viewer: ConsoleViewer,
): Promise<{ ticket: TicketRow; messages: TicketMessageRow[] } | null> {
  const db = getReadDb() ?? getDb();
  if (!db) return null;

  const [ticketRow] = await db
    .select()
    .from(schema.tickets)
    .where(eq(schema.tickets.id, ticketId))
    .limit(1);
  if (!ticketRow) return null;
  if (viewer.role !== "admin" && ticketRow.userId !== viewer.userId) return null;

  const msgCondition =
    viewer.role === "admin"
      ? eq(schema.ticketMessages.ticketId, ticketRow.id)
      : and(
          eq(schema.ticketMessages.ticketId, ticketRow.id),
          eq(schema.ticketMessages.isInternal, false),
        );

  const messageRows = await db
    .select()
    .from(schema.ticketMessages)
    .where(msgCondition)
    .orderBy(asc(schema.ticketMessages.createdAt), asc(schema.ticketMessages.id));

  const userIds = Array.from(
    new Set([
      ticketRow.userId,
      ...(ticketRow.assignedAdminId ? [ticketRow.assignedAdminId] : []),
      ...messageRows.map((m) => m.authorId),
    ]),
  );

  const userRows =
    userIds.length > 0
      ? await db
          .select({
            id: schema.consoleUsers.id,
            email: schema.consoleUsers.email,
            name: schema.consoleUsers.name,
          })
          .from(schema.consoleUsers)
          .where(inArray(schema.consoleUsers.id, userIds))
      : [];
  const userMap = new Map(userRows.map((u) => [u.id, u]));

  const owner = userMap.get(ticketRow.userId);
  const admin = ticketRow.assignedAdminId ? userMap.get(ticketRow.assignedAdminId) : undefined;

  return {
    ticket: toTicket(ticketRow, {
      userEmail: owner?.email,
      userName: owner?.name,
      assignedAdminEmail: admin?.email ?? null,
      messageCount: messageRows.length,
    }),
    messages: messageRows.map((msg) => {
      const author = userMap.get(msg.authorId);
      return toTicketMessage(msg, {
        authorEmail: author?.email,
        authorName: author?.name,
      });
    }),
  };
}

/** Lists all configured static egress IPs with masked proxy URLs and assigned account counts. */
export async function listEgressIps(): Promise<EgressIpView[]> {
  const db = getReadDb() ?? getDb();
  if (!db) return [];

  const [ipRows, accountCounts] = await Promise.all([
    db
      .select()
      .from(schema.egressIps)
      .orderBy(asc(schema.egressIps.label), asc(schema.egressIps.id)),
    db
      .select({
        egressIpId: schema.gatewayAccounts.egressIpId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.gatewayAccounts)
      .where(isNotNull(schema.gatewayAccounts.egressIpId))
      .groupBy(schema.gatewayAccounts.egressIpId),
  ]);

  const countMap = new Map<string, number>();
  for (const row of accountCounts) {
    if (row.egressIpId) countMap.set(row.egressIpId, Number(row.count));
  }

  return ipRows.map((row) => toEgressIpView(row, countMap.get(row.id) ?? 0));
}

export interface AuditLogQuery {
  limit?: number;
  actorUserId?: string;
  action?: string;
  targetType?: string;
}

/** Lists recent immutable admin/operator audit trail records. */
export async function listAuditLogs(options: AuditLogQuery = {}): Promise<AuditLogRow[]> {
  const db = getReadDb() ?? getDb();
  if (!db) return [];

  const limit = Math.min(500, Math.max(1, Math.floor(options.limit ?? 100)));
  const conditions: SQL[] = [];
  if (options.actorUserId) {
    conditions.push(eq(schema.auditLogs.actorUserId, options.actorUserId));
  }
  if (options.action) {
    conditions.push(eq(schema.auditLogs.action, options.action));
  }
  if (options.targetType) {
    conditions.push(eq(schema.auditLogs.targetType, options.targetType));
  }

  const base = db
    .select()
    .from(schema.auditLogs)
    .orderBy(desc(schema.auditLogs.createdAt), desc(schema.auditLogs.id))
    .limit(limit);
  const rows = conditions.length > 0 ? await base.where(and(...conditions)) : await base;
  return rows.map(toAuditLog);
}

/** Lists console users without exposing password hashes (admin console helper). */
export async function listConsoleUsers(): Promise<ConsoleUserRow[]> {
  const db = getReadDb() ?? getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(schema.consoleUsers)
    .orderBy(asc(schema.consoleUsers.createdAt), asc(schema.consoleUsers.email));
  return rows.map(toConsoleUser);
}

/** Every announcement, newest first — the admin surface renders the full list including drafts. */
export async function listAnnouncements(): Promise<Announcement[]> {
  const db = getReadDb() ?? getDb();
  if (!db) return ANNOUNCEMENTS;
  const rows = await db
    .select()
    .from(schema.announcements)
    .orderBy(desc(schema.announcements.priority), desc(schema.announcements.createdAt))
    .limit(100);
  return rows.map(toAnnouncement);
}

/**
 * Announcements a visitor may see right now: active, inside their window, highest priority first.
 * The time comparison runs in Postgres so two replicas cannot disagree about "now".
 */
export async function listLiveAnnouncements(): Promise<Announcement[]> {
  const db = getReadDb() ?? getDb();
  if (!db) {
    const now = Date.now();
    return ANNOUNCEMENTS.filter((item) => isAnnouncementLive(item, new Date(now))).sort((a, b) =>
      a.priority !== b.priority ? b.priority - a.priority : Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  }
  const rows = await db
    .select()
    .from(schema.announcements)
    .where(
      sql`${schema.announcements.active}
        and (${schema.announcements.startsAt} is null or ${schema.announcements.startsAt} <= now())
        and (${schema.announcements.endsAt} is null or ${schema.announcements.endsAt} > now())`,
    )
    .orderBy(desc(schema.announcements.priority), desc(schema.announcements.createdAt))
    .limit(20);
  return rows.map(toAnnouncement);
}
