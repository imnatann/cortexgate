import { eq } from "drizzle-orm";
import { comboSteps, combos, models, pops } from "@/lib/db/schema";
import { getDb } from "@/lib/db/queries";
import { verifyKey } from "@/lib/db/keys";
import { resolvePrice } from "@/lib/providers/billing";
import { acquire } from "@/lib/providers/concurrency";
import { respond } from "@/lib/providers/gateway";
import { getProvider, upstreamModel } from "@/lib/providers/registry";
import { loadProviderSettings, resolveConfig } from "@/lib/providers/settings";
import type { ChatMessage, ChatRequest, ProviderAdapter } from "@/lib/providers/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, type: string, message: string, headers?: Record<string, string>) =>
  Response.json({ error: { type, message } }, { status, headers });

/** Characters/4, floored at one token, which is how the playground already estimates usage. */
const countTokens = (text: string) => Math.max(1, Math.ceil(text.length / 4));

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
      // The cap is a pre-flight estimate; the actual charge comes from upstream-reported usage
      // and can differ for non-English prompts.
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

  // Keys are verified against the stored SHA-256, so a display prefix is not a credential.
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token.length < 10) {
    return fail(401, "authentication_error", "Send an API key as `Authorization: Bearer sk-cg-...`.");
  }
  const key = await verifyKey(token);
  if (!key) return fail(401, "authentication_error", "No API key matches that prefix.");

  let raw: RawRequest;
  try {
    raw = (await request.json()) as RawRequest;
  } catch {
    return fail(400, "invalid_request_error", "The body is not valid JSON.");
  }
  const parsed = parseBody(raw);
  if ("error" in parsed) return fail(400, "invalid_request_error", parsed.error);
  const { request: chat } = parsed;

  const catalog = await db.select().from(models);
  const routes = await db.select().from(combos);
  const route = routes.find((row) => row.slug === chat.model);
  const steps = route ? await db.select().from(comboSteps).where(eq(comboSteps.comboId, route.id)) : [];
  // A combo answers from its PRIMARY step, the same step the studio labels as the entry point.
  const primary = steps.find((step) => step.position === 0);
  const modelId = route ? primary?.modelId : chat.model;
  const model = catalog.find((row) => row.id === modelId);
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

  const allSettings = await loadProviderSettings();
  const wanted = (
    request.headers.get("x-cortexgate-provider") ??
    process.env.CORTEXGATE_PROVIDER ??
    ""
  )
    .trim()
    .toLowerCase();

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
    // Refuse up front when the caller pinned a provider that cannot be reached, instead of silently
    // answering from a different upstream than the one they asked for.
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
    // Ambiguous means simulated: a request is never sent to a guessed upstream.
    const usable = allSettings.filter((entry) => entry.configured);
    provider = usable.length === 1 ? (getProvider(usable[0]!.id) ?? null) : null;
  }
  const config = provider
    ? (await resolveConfig(provider)).config
    : { baseUrl: "", apiKey: "" };

  const settings = provider ? allSettings.find((entry) => entry.id === provider.id) : undefined;
  const modelRow = settings?.models.find((entry) => entry.modelId === model.id);
  // The ask price is the provider's discount off the official list price; `null` means list price.
  const price = resolvePrice({
    poolInMicros: model.poolInMicros,
    poolOutMicros: model.poolOutMicros,
    listInMicros: model.listInMicros,
    listOutMicros: model.listOutMicros,
    askPct: modelRow?.askPct ?? settings?.askPct ?? null,
  });

  const promptTokens = countTokens(chat.messages.map((message) => message.content).join("\n"));
  // Pre-flight estimate only: the charge comes from upstream-reported usage, priced at the ask rate.
  const worstCase = Math.round(
    (promptTokens * price.inMicros + chat.maxTokens * price.outMicros) / 1_000_000,
  );
  if (key.spendMicros + worstCase > key.capMicros) {
    return fail(
      402,
      "insufficient_quota",
      `Key \`${key.name}\` would exceed its cap. Raise the cap on /keys or use another key.`,
    );
  }

  const edge = await db.select().from(pops).orderBy(pops.code).limit(1);

  // One slot per upstream request: the provider's `maxConcurrent` is a real ceiling, not a label.
  const limit = settings?.maxConcurrent ?? 4;
  const release = provider ? acquire(provider.id, limit) : () => {};
  if (release === null) {
    return fail(
      429,
      "concurrency_limit",
      `${settings?.label ?? provider?.label ?? "Provider"} is at its max concurrency of ${limit}. Retry shortly.`,
      { "retry-after": "1" },
    );
  }

  // A throw between the reservation and `respond` — a sealed config row that will not open, a
  // database error — must still free the slot, or the provider sits at its ceiling forever.
  try {
    // Failover is the combo's second step, and only when that model is served by a configured
    // provider with serving enabled: an unconfigured or switched-off hop is just a second way to fail.
    const second = steps.find((step) => step.position === 1);
    const secondModel = second ? catalog.find((row) => row.id === second.modelId) : undefined;
    const secondSettings = secondModel
      ? allSettings.find(
          (entry) =>
            entry.configured &&
            entry.models.some((row) => row.modelId === secondModel.id && row.serving),
        )
      : undefined;
    const secondProvider = secondSettings ? getProvider(secondSettings.id) : undefined;
    const failover =
      secondModel && secondSettings && secondProvider
        ? {
            provider: secondProvider,
            config: (await resolveConfig(secondProvider)).config,
            upstreamModelId: upstreamModel(secondModel.id, secondProvider),
            // The fallback is a real upstream: it needs its own ceiling, not the primary's slot.
            maxConcurrent: secondSettings.maxConcurrent,
            model: {
              id: secondModel.id,
              poolInMicros: secondModel.poolInMicros,
              poolOutMicros: secondModel.poolOutMicros,
            },
            price: resolvePrice({
              poolInMicros: secondModel.poolInMicros,
              poolOutMicros: secondModel.poolOutMicros,
              listInMicros: secondModel.listInMicros,
              listOutMicros: secondModel.listOutMicros,
              askPct:
                secondSettings.models.find((row) => row.modelId === secondModel.id)?.askPct ??
                secondSettings.askPct ??
                null,
            }),
          }
        : undefined;

    return await respond({
      db,
      key: { id: key.id },
      model: { id: model.id, poolInMicros: model.poolInMicros, poolOutMicros: model.poolOutMicros },
      providerId: provider?.id ?? null,
      routeName,
      pop: edge[0]?.code ?? "SGP-01",
      provider,
      config,
      upstreamModelId: provider ? upstreamModel(model.id, provider) : model.id,
      request: chat,
      // The trace id is the traces primary key: a collision would roll back a charge for a request
      // that already streamed, so it needs far more than a timestamp's worth of entropy.
      requestId: `req_${crypto.randomUUID().replace(/-/g, "")}`,
      signal: request.signal,
      price,
      serving: modelRow ? modelRow.serving : true,
      onRelease: release,
      ...(failover ? { failover } : {}),
    });
  } catch (error) {
    // Idempotent, so a `respond` that already released is unaffected.
    release();
    throw error;
  }
}

/** Lists which upstreams are reachable, so an operator can debug config without reading env. */
export async function GET() {
  const allSettings = await loadProviderSettings();
  return Response.json({
    object: "list",
    data: allSettings.map((provider) => ({
      id: provider.id,
      label: provider.label,
      protocol: provider.protocol,
      configured: provider.configured,
      enabled: provider.enabled,
    })),
  });
}
