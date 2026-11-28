import { eq, sql } from "drizzle-orm";
import { apiKeys, comboSteps, combos, models, pops, traces } from "@/lib/db/schema";
import { getDb } from "@/lib/db/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatRequest {
  model?: unknown;
  messages?: unknown;
  max_tokens?: unknown;
  stream?: unknown;
}

const fail = (status: number, type: string, message: string) =>
  Response.json({ error: { type, message } }, { status });

/** Characters/4, floored at one token, which is how the playground already estimates usage. */
const countTokens = (text: string) => Math.max(1, Math.ceil(text.length / 4));

const REPLIES = [
  "Pooled capacity answered this request. The route resolved to a single upstream, so the completion you see is one hop, not an aggregate of several.",
  "Billing is per token against the pool rate of the model that answered, not against its list price. The charge appears on the trace and on the key's running spend.",
  "Failover is recorded per attempt: the hop that produced this text is billed, and a failed hop before it would carry a zero charge.",
  "Cache affinity is keyed on the prompt prefix. A repeat of this prefix would bill its input at the cached rate rather than the full pool rate.",
];

/**
 * The gateway's only job is to make one request visible: resolve a route, bill it at pool
 * rates, and record a trace row. The completion text is simulated — this repo has no upstream
 * credentials — so the response carries `x-cortexgate-simulated: true`.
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
  // so the endpoint accepts any token that begins one of them. Real keys need hashing first.
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  // "sk-cg-" is 6 characters and the seeded prefix fragment is 4 hex, so 10 is the shortest key.
  if (token.length < 10) {
    return fail(401, "authentication_error", "Send an API key as `Authorization: Bearer sk-cg-...`.");
  }
  const keys = await db.select().from(apiKeys);
  const key = keys.find((row) => row.prefix.startsWith(token));
  if (!key) {
    return fail(401, "authentication_error", "No API key matches that prefix.");
  }

  let body: ChatRequest;
  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return fail(400, "invalid_request_error", "The body is not valid JSON.");
  }
  if (body.stream === true) {
    return fail(
      400,
      "invalid_request_error",
      "stream is not implemented in this build; send stream:false or omit it.",
    );
  }
  if (typeof body.model !== "string" || body.model === "") {
    return fail(400, "invalid_request_error", "`model` is required.");
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return fail(400, "invalid_request_error", "`messages` must be a non-empty array.");
  }

  const prompt = body.messages
    .map((message) => {
      const entry = message as { role?: unknown; content?: unknown };
      return `${typeof entry.role === "string" ? entry.role : "user"}: ${String(entry.content ?? "")}`;
    })
    .join("\n");

  const catalog = await db.select().from(models);
  const routes = await db.select().from(combos);
  const route = routes.find((row) => row.slug === body.model);
  // A combo answers from its PRIMARY step, the same step the studio labels as the entry point.
  const primary = route
    ? (await db.select().from(comboSteps).where(eq(comboSteps.comboId, route.id))).find(
        (step) => step.position === 0,
      )
    : undefined;
  const modelId = route ? primary?.modelId : body.model;
  const model = catalog.find((row) => row.id === modelId);
  if (!model) {
    return fail(
      404,
      "invalid_request_error",
      `Unknown model or combo \`${body.model}\`. Use a combo slug or a model id from /models.`,
    );
  }

  const allowed = key.allowedRoutes;
  const routeName = route ? route.slug : "direct";
  if (!allowed.includes("All models") && !allowed.includes(routeName) && !allowed.includes(model.id)) {
    return fail(
      403,
      "permission_error",
      `Key \`${key.name}\` is not scoped to \`${routeName}\`.`,
    );
  }

  const tokensIn = countTokens(prompt);
  const requested = typeof body.max_tokens === "number" ? body.max_tokens : 512;
  const reply = REPLIES[Math.abs(tokensIn + model.id.length) % REPLIES.length]!;
  const tokensOut = Math.min(Math.max(1, requested), countTokens(reply));
  // poolInMicros is micro-USD per 1M tokens, so tokens x rate / 1M is already micro-USD.
  const costMicros = Math.round(
    (tokensIn * model.poolInMicros + tokensOut * model.poolOutMicros) / 1_000_000,
  );

  if (key.spendMicros + costMicros > key.capMicros) {
    return fail(
      402,
      "insufficient_quota",
      `Key \`${key.name}\` would exceed its cap. Raise the cap on /keys or use another key.`,
    );
  }

  const started = Date.now();
  const id = `req_${Math.floor(Math.random() * 0xfffffff)
    .toString(16)
    .padStart(7, "0")}`;
  const time = new Date().toISOString().slice(11, 19);
  const edge = await db.select().from(pops).orderBy(pops.code).limit(1);

  await db.insert(traces).values({
    id,
    time,
    recordedAt: new Date(),
    route: routeName,
    modelId: model.id,
    pop: edge[0]?.code ?? "SGP-01",
    ttftMs: Math.max(1, Date.now() - started),
    tokensIn,
    tokensOut,
    costMicros,
    status: "200 OK",
  });
  await db
    .update(apiKeys)
    .set({
      spendMicros: sql`${apiKeys.spendMicros} + ${costMicros}`,
      lastUsed: "just now",
    })
    .where(eq(apiKeys.id, key.id));

  return Response.json(
    {
      id: `chatcmpl_${id.slice(4)}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: model.id,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: reply },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: tokensIn,
        completion_tokens: tokensOut,
        total_tokens: tokensIn + tokensOut,
      },
    },
    {
      headers: {
        "x-cortexgate-trace-id": id,
        "x-cortexgate-cost-micros": String(costMicros),
        "x-cortexgate-simulated": "true",
      },
    },
  );
}
