import { asc, eq, inArray } from "drizzle-orm";
import { catalogCache } from "@/lib/cache";
import { upstreamBreakers } from "@/lib/circuit-breaker";
import { comboSteps, combos, models, pops } from "@/lib/db/schema";
import { getDb } from "@/lib/db/queries";
import {
  getUserBalanceMicros,
  releaseQuotaReservation,
  reserveQuota,
  verifyKey,
} from "@/lib/db/keys";
import { getRuntimeEnv, getStagingUpstreamMode, isKeyRejectedByEnvironment } from "@/lib/env";
import { hashRequestPayload, lookupIdempotentResponse, storeIdempotentResponse } from "@/lib/idempotency";
import { recordGatewayOutcome, recordLatency } from "@/lib/observability";
import { resolvePrice } from "@/lib/providers/billing";
import { acquireDistributed } from "@/lib/providers/concurrency";
import { getEgressDispatcher } from "@/lib/providers/egress";
import { respond, type FailoverTarget } from "@/lib/providers/gateway";
import { getProvider, upstreamModel } from "@/lib/providers/registry";
import { loadProviderSettings, resolveConfig } from "@/lib/providers/settings";
import type { ChatMessage, ChatRequest, ProviderAdapter } from "@/lib/providers/types";
import { consumeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, type: string, message: string, headers?: Record<string, string>) => {
  recordGatewayOutcome({ status });
  return Response.json(
    { error: { type, message } },
    { status, headers: { "x-cortexgate-env": getRuntimeEnv(), ...headers } },
  );
};

/** Characters/4, floored at one token, which is how the playground already estimates usage. */
const countTokens = (text: string) => Math.max(1, Math.ceil(text.length / 4));

function clientIp(request: Request): string {
  const forwarded = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return forwarded || realIp || "local";
}

interface RawRequest {
  model?: unknown;
  messages?: unknown;
  max_tokens?: unknown;
  temperature?: unknown;
  top_p?: unknown;
  stream?: unknown;
}

/** Validates the [OI] body into the gateway's own shape, rejecting rather than guessing. */
function parseBody(raw: RawRequest): { request: ChatRequest & { maxTokens: number } } | { error: string } {
  if (typeof raw.model !== "string" || raw.model === "") return { error: "`model` is required." };
  if (!Array.isArray(raw.messages) || raw.messages.length === 0) {
    return { error: "`messages` must be a non-empty array." };
  }

  const messages: ChatMessage[] = [];
  for (const entry of raw.messages) {
    const message = entry as { role?: unknown; content?: unknown };
    const role = message.role;
    if (role !== "system" && role !== "user" && role !== "assistant" && role !== "tool") {
      return { error: "Every message needs role system, user, assistant or tool." };
    }
    if (typeof message.content !== "string") {
      return { error: "Every message needs a string `content`." };
    }
    messages.push({ role, content: message.content });
  }

  return {
    request: {
      model: raw.model,
      messages,
      stream: raw.stream === true,
      maxTokens: typeof raw.max_tokens === "number" ? raw.max_tokens : 1024,
      ...(typeof raw.temperature === "number" ? { temperature: raw.temperature } : {}),
      ...(typeof raw.top_p === "number" ? { topP: raw.top_p } : {}),
    },
  };
}

/**
 * The gateway. Speaks [OI] Chat Completions to the caller, and speaks whatever the selected
 * upstream speaks on the other side — the adapter registry owns that difference.
 */
export async function POST(request: Request) {
  const db = getDb();
  if (!db) {
    return fail(
      503,
      "service_unavailable",
      "The gateway needs DATABASE_URL: a request that is not recorded as a trace is not a request this build can honour.",
    );
  }

  const ipLimit = await consumeRateLimit(db, `gw:ip:${clientIp(request)}`, 60, 2);
  if (!ipLimit.allowed) {
    return fail(
      429,
      "rate_limit_exceeded",
      `Too many requests from this IP. Retry after ${ipLimit.retryAfterSec}s.`,
      {
        "retry-after": String(ipLimit.retryAfterSec),
        "x-ratelimit-limit": String(ipLimit.limit),
        "x-ratelimit-remaining": String(ipLimit.remaining),
      },
    );
  }

  // Keys are verified against the stored SHA-256, so a display prefix is not a credential.
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token.length < 10) {
    return fail(401, "authentication_error", "Send an API key as `Authorization: Bearer sk-cg-...`.");
  }
  const keyEnvCheck = isKeyRejectedByEnvironment(token);
  if (keyEnvCheck.rejected) {
    return fail(401, "authentication_error", keyEnvCheck.reason ?? "API key rejected by runtime environment policy.");
  }
  const key = await verifyKey(token);
  if (!key) return fail(401, "authentication_error", "No API key matches that prefix.");

  const keyLimit = await consumeRateLimit(db, `gw:key:${key.id}`, 120, 4);
  if (!keyLimit.allowed) {
    return fail(
      429,
      "rate_limit_exceeded",
      `API key \`${key.name}\` exceeded its request rate limit. Retry after ${keyLimit.retryAfterSec}s.`,
      {
        "retry-after": String(keyLimit.retryAfterSec),
        "x-ratelimit-limit": String(keyLimit.limit),
        "x-ratelimit-remaining": String(keyLimit.remaining),
      },
    );
  }

  let raw: RawRequest;
  try {
    raw = (await request.json()) as RawRequest;
  } catch {
    return fail(400, "invalid_request_error", "The body is not valid JSON.");
  }
  const parsed = parseBody(raw);
  if ("error" in parsed) return fail(400, "invalid_request_error", parsed.error);
  const { request: chat } = parsed;

  const wanted = (
    request.headers.get("x-cortexgate-provider") ??
    process.env.CORTEXGATE_PROVIDER ??
    ""
  )
    .trim()
    .toLowerCase();

  const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
  const requestHash =
    idempotencyKey && !chat.stream
      ? hashRequestPayload({ keyId: key.id, wanted, chat })
      : "";

  if (idempotencyKey && !chat.stream) {
    const existing = await lookupIdempotentResponse(
      db,
      idempotencyKey,
      "/api/v1/chat/completions",
      requestHash,
    );
    if (existing.kind === "conflict") {
      return fail(
        409,
        "idempotency_conflict",
        "Idempotency-Key was already used with a different request payload.",
      );
    }
    if (existing.kind === "replay") {
      recordGatewayOutcome({ status: existing.statusCode, replayed: true });
      return new Response(existing.body, {
        status: existing.statusCode,
        headers: {
          "content-type": "application/json; charset=utf-8",
          ...existing.headers,
          "x-idempotent-replay": "true",
        },
      });
    }
  }

  const lookupStarted = performance.now();
  const routeBundle = await catalogCache.getOrLoad(`route:${chat.model}`, async () => {
    const [route] = await db
      .select()
      .from(combos)
      .where(eq(combos.slug, chat.model))
      .limit(1);
    const steps = route
      ? await db
          .select()
          .from(comboSteps)
          .where(eq(comboSteps.comboId, route.id))
          .orderBy(asc(comboSteps.position))
      : [];
    const ids = route ? steps.map((s) => s.modelId) : [chat.model];
    const matchedModels = ids.length
      ? await db.select().from(models).where(inArray(models.id, ids))
      : [];
    return { route: route ?? null, steps, matchedModels };
  }, 15_000) as {
    route: (typeof combos.$inferSelect) | null;
    steps: (typeof comboSteps.$inferSelect)[];
    matchedModels: (typeof models.$inferSelect)[];
  };
  recordLatency("db_query_ms", performance.now() - lookupStarted);

  const { route, steps, matchedModels } = routeBundle;
  if (route && !route.isSystem && route.userId !== null && route.userId !== key.userId) {
    return fail(
      403,
      "permission_error",
      `Combo \`${route.slug}\` belongs to another workspace.`,
    );
  }

  const primaryStep = steps.find((step) => step.position === 0);
  const primaryModelId = route ? primaryStep?.modelId : chat.model;
  const model = matchedModels.find((row) => row.id === primaryModelId);
  if (!model) {
    return fail(
      404,
      "invalid_request_error",
      `Unknown model or combo \`${chat.model}\`. Use a combo slug or a model id from /models.`,
    );
  }

  const routeName = route ? route.slug : "direct";
  const allowed = key.allowedRoutes;
  if (!allowed.includes("All models") && !allowed.includes(routeName) && !allowed.includes(model.id)) {
    return fail(403, "permission_error", `Key \`${key.name}\` is not scoped to \`${routeName}\`.`);
  }

  if (key.userId) {
    const balanceMicros = await getUserBalanceMicros(db, key.userId);
    if (balanceMicros <= 0) {
      return fail(
        402,
        "insufficient_balance",
        "Insufficient workspace wallet balance. Deposit credits on /wallet to continue.",
      );
    }
  }

  const allSettings = await loadProviderSettings();

  let provider: ProviderAdapter | null = null;
  if (wanted !== "") {
    const known = allSettings.find((entry) => entry.id === wanted);
    if (!known) {
      return fail(
        400,
        "invalid_request_error",
        `Unknown provider \`${wanted}\`. Known: ${allSettings.map((entry) => entry.id).join(", ")}.`,
      );
    }
    if (!known.configured) {
      return known.missing === "disabled"
        ? fail(503, "provider_unavailable", `Provider \`${wanted}\` is disabled. Enable it on /providers.`)
        : fail(
            503,
            "provider_unavailable",
            `Provider \`${wanted}\` is not configured. Set ${known.envPrefix}_BASE_URL and ${known.envPrefix}_API_KEY.`,
          );
    }
    provider = getProvider(known.id) ?? null;
  } else {
    const usable = allSettings.filter((entry) => entry.configured);
    provider = usable.length === 1 ? (getProvider(usable[0]!.id) ?? null) : null;
  }

  // Build full ordered failover chain (combo steps 1..N) filtered by ceiling & serving flag.
  const failoverChain: FailoverTarget[] = [];
  if (route) {
    for (const step of steps) {
      if (step.position <= 0) continue;
      const stepModel = matchedModels.find((row) => row.id === step.modelId);
      if (!stepModel) continue;
      const candidateSettings = allSettings.find(
        (entry) =>
          entry.configured &&
          entry.models.some((row) => row.modelId === stepModel.id && row.serving),
      );
      const candidateProvider = candidateSettings ? getProvider(candidateSettings.id) : undefined;
      if (!candidateSettings || !candidateProvider) continue;
      const candidatePrice = resolvePrice({
        poolInMicros: stepModel.poolInMicros,
        poolOutMicros: stepModel.poolOutMicros,
        listInMicros: stepModel.listInMicros,
        listOutMicros: stepModel.listOutMicros,
        askPct:
          candidateSettings.models.find((row) => row.modelId === stepModel.id)?.askPct ??
          candidateSettings.askPct ??
          null,
      });
      if (route.priceCeilingMicros > 0 && candidatePrice.inMicros > route.priceCeilingMicros) {
        continue;
      }
      const resolvedFallback = await resolveConfig(candidateProvider);
      if (resolvedFallback.config.apiKey === "") continue;
      let fallbackDispatcher: unknown;
      try {
        fallbackDispatcher = getEgressDispatcher(resolvedFallback.egressIp);
      } catch {
        continue;
      }
      failoverChain.push({
        provider: candidateProvider,
        config: resolvedFallback.config,
        upstreamModelId: upstreamModel(stepModel.id, candidateProvider),
        maxConcurrent: candidateSettings.maxConcurrent,
        model: {
          id: stepModel.id,
          poolInMicros: stepModel.poolInMicros,
          poolOutMicros: stepModel.poolOutMicros,
        },
        price: candidatePrice,
        accountId: resolvedFallback.accountId,
        accountLabel: resolvedFallback.accountLabel,
        egressIpId: resolvedFallback.egressIp?.id ?? null,
        egressIpLabel: resolvedFallback.egressIp?.label ?? null,
        egressDispatcher: fallbackDispatcher,
      });
    }
  }

  if (provider && !upstreamBreakers.canPass(provider.id) && failoverChain.length === 0) {
    recordGatewayOutcome({ status: 503, circuitOpen: true });
    return fail(
      503,
      "circuit_open",
      `Provider \`${provider.label}\` circuit breaker is temporarily open. Retry shortly.`,
      { "retry-after": "5" },
    );
  }

  const resolvedPrimary = provider
    ? await resolveConfig(provider)
    : {
        config: { baseUrl: "", apiKey: "" },
        enabled: true,
        accountId: null,
        accountLabel: null,
        egressIp: null,
      };
  if (provider && resolvedPrimary.config.apiKey === "") {
    return fail(
      503,
      "provider_unavailable",
      `Provider \`${provider.id}\` has no eligible active account under its Static IP policy.`,
    );
  }
  let primaryDispatcher: unknown;
  try {
    primaryDispatcher = getEgressDispatcher(resolvedPrimary.egressIp);
  } catch (error) {
    return fail(
      503,
      "provider_unavailable",
      error instanceof Error ? error.message : "Invalid static egress proxy URL configuration.",
    );
  }
  const config = resolvedPrimary.config;

  const settings = provider ? allSettings.find((entry) => entry.id === provider.id) : undefined;
  const modelRow = settings?.models.find((entry) => entry.modelId === model.id);
  const price = resolvePrice({
    poolInMicros: model.poolInMicros,
    poolOutMicros: model.poolOutMicros,
    listInMicros: model.listInMicros,
    listOutMicros: model.listOutMicros,
    askPct: modelRow?.askPct ?? settings?.askPct ?? null,
  });

  const promptTokens = countTokens(chat.messages.map((message) => message.content).join("\n"));
  const worstCase = Math.round(
    (promptTokens * price.inMicros + chat.maxTokens * price.outMicros) / 1_000_000,
  );
  const reserved = await reserveQuota(db, key.id, worstCase);
  if (!reserved) {
    return fail(
      402,
      "insufficient_quota",
      `Key \`${key.name}\` would exceed its cap. Raise the cap on /keys or use another key.`,
    );
  }

  const edgeCode = (await catalogCache.getOrLoad("pop:primary", async () => {
    const [row] = await db.select({ code: pops.code }).from(pops).orderBy(pops.code).limit(1);
    return row?.code ?? "SGP-01";
  }, 60_000)) as string;

  const limit = settings?.maxConcurrent ?? 4;
  const release = provider
    ? await acquireDistributed(db, provider.id, limit)
    : async () => {};
  if (release === null) {
    await releaseQuotaReservation(db, key.id, worstCase);
    return fail(
      429,
      "concurrency_limit",
      `${settings?.label ?? provider?.label ?? "Provider"} is at its max concurrency of ${limit}. Retry shortly.`,
      { "retry-after": "1" },
    );
  }

  try {
    const response = await respond({
      db,
      key: { id: key.id },
      userId: key.userId,
      model: { id: model.id, poolInMicros: model.poolInMicros, poolOutMicros: model.poolOutMicros },
      providerId: provider?.id ?? null,
      accountId: resolvedPrimary.accountId,
      accountLabel: resolvedPrimary.accountLabel,
      egressIpId: resolvedPrimary.egressIp?.id ?? null,
      egressIpLabel: resolvedPrimary.egressIp?.label ?? null,
      egressDispatcher: primaryDispatcher,
      routeName,
      pop: edgeCode,
      provider,
      config,
      upstreamModelId: provider ? upstreamModel(model.id, provider) : model.id,
      request: chat,
      requestId: `req_${crypto.randomUUID().replace(/-/g, "")}`,
      signal: request.signal,
      price,
      serving: modelRow ? modelRow.serving : true,
      reservedMicros: worstCase,
      hedgeMs: route?.hedgeMs,
      onRelease: release,
      ...(failoverChain.length > 0 ? { failoverChain } : {}),
    });

    if (idempotencyKey && !chat.stream && response.status === 200) {
      const cloned = response.clone();
      const bodyText = await cloned.text();
      await storeIdempotentResponse(db, {
        key: idempotencyKey,
        route: "/api/v1/chat/completions",
        requestHash,
        statusCode: response.status,
        headers: {
          "x-cortexgate-trace-id": response.headers.get("x-cortexgate-trace-id") ?? "",
          "x-cortexgate-provider": response.headers.get("x-cortexgate-provider") ?? "simulated",
        },
        body: bodyText,
      });
    }

    return response;
  } catch (error) {
    await release();
    await releaseQuotaReservation(db, key.id, worstCase).catch(() => undefined);
    throw error;
  }
}

/** Lists which upstreams are reachable, so an operator can debug config without reading env. */
export async function GET() {
  const allSettings = await loadProviderSettings();
  const runtimeEnv = getRuntimeEnv();
  return Response.json({
    object: "list",
    environment: runtimeEnv,
    upstreamMode: getStagingUpstreamMode(runtimeEnv),
    data: allSettings.map((provider) => ({
      id: provider.id,
      label: provider.label,
      protocol: provider.protocol,
      configured: provider.configured,
      enabled: provider.enabled,
      circuitState: upstreamBreakers.stateOf(provider.id),
    })),
  });
}
