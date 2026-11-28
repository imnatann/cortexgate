import { eq } from "drizzle-orm";
import { apiKeys, comboSteps, combos, models, pops } from "@/lib/db/schema";
import { getDb } from "@/lib/db/queries";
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

  // Demo boundary, not authentication: keys are seeded as display prefixes ("sk-cg-1c77...8d3b"),
  // so any token that begins one of them is accepted. Real keys need hashing first.
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token.length < 10) {
    return fail(401, "authentication_error", "Send an API key as `Authorization: Bearer sk-cg-...`.");
  }
  const keys = await db.select().from(apiKeys);
  const key = keys.find((row) => row.prefix.startsWith(token));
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
  // A combo answers from its PRIMARY step, the same step the studio labels as the entry point.
  const primary = route
    ? (await db.select().from(comboSteps).where(eq(comboSteps.comboId, route.id))).find(
        (step) => step.position === 0,
      )
    : undefined;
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

  const settings = await loadProviderSettings();
  const wanted = (
    request.headers.get("x-cortexgate-provider") ??
    process.env.CORTEXGATE_PROVIDER ??
    ""
  )
    .trim()
    .toLowerCase();

  let provider: ProviderAdapter | null = null;
  if (wanted !== "") {
    const known = settings.find((entry) => entry.id === wanted);
    if (!known) {
      return fail(
        400,
        "invalid_request_error",
        `Unknown provider \`${wanted}\`. Known: ${settings.map((entry) => entry.id).join(", ")}.`,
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
    const usable = settings.filter((entry) => entry.configured);
    provider = usable.length === 1 ? (getProvider(usable[0]!.id) ?? null) : null;
  }
  const config = provider
    ? (await resolveConfig(provider)).config
    : { baseUrl: "", apiKey: "" };

  const promptTokens = countTokens(chat.messages.map((message) => message.content).join("\n"));
  const worstCase = Math.round(
    (promptTokens * model.poolInMicros + chat.maxTokens * model.poolOutMicros) / 1_000_000,
  );
  if (key.spendMicros + worstCase > key.capMicros) {
    return fail(
      402,
      "insufficient_quota",
      `Key \`${key.name}\` would exceed its cap. Raise the cap on /keys or use another key.`,
    );
  }

  const edge = await db.select().from(pops).orderBy(pops.code).limit(1);

  return respond({
    db,
    key: { id: key.id },
    model: { id: model.id, poolInMicros: model.poolInMicros, poolOutMicros: model.poolOutMicros },
    routeName,
    pop: edge[0]?.code ?? "SGP-01",
    provider,
    config,
    upstreamModelId: provider ? upstreamModel(model.id, provider) : model.id,
    request: chat,
    requestId: `req_${Math.floor(Math.random() * 0xfffffff)
      .toString(16)
      .padStart(7, "0")}`,
    signal: request.signal,
  });
}

/** Lists which upstreams are reachable, so an operator can debug config without reading env. */
export async function GET() {
  const settings = await loadProviderSettings();
  return Response.json({
    object: "list",
    data: settings.map((provider) => ({
      id: provider.id,
      label: provider.label,
      protocol: provider.protocol,
      configured: provider.configured,
      enabled: provider.enabled,
    })),
  });
}
