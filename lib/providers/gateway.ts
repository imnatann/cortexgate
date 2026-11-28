import { eq, sql } from "drizzle-orm";
import { apiKeys, traces } from "@/lib/db/schema";
import type { getDb } from "@/lib/db/queries";
import { chatChunk, readSse, SSE_DONE, sseFrame } from "./sse";
import type { ChatRequest, ProviderAdapter, ProviderConfig, ProviderEvent } from "./types";

type Db = NonNullable<ReturnType<typeof getDb>>;

export interface UsageTotals {
  promptTokens: number;
  completionTokens: number;
  cachedPromptTokens: number;
}

/** The seeded models row, enough to bill the request. */
export interface BillingModel {
  id: string;
  poolInMicros: number;
  poolOutMicros: number;
}

export interface GatewayInput {
  db: Db;
  key: { id: string };
  model: BillingModel;
  routeName: string;
  pop: string;
  provider: ProviderAdapter | null;
  /** Resolved upstream config, from the database when a row exists, else env. */
  config: ProviderConfig;
  upstreamModelId: string;
  request: ChatRequest;
  requestId: string;
  signal: AbortSignal;
}

const SIMULATED = [
  "Pooled capacity answered this request. The route resolved to a single upstream, so the completion you see is one hop, not an aggregate of several.",
  "Billing is per token against the pool rate of the model that answered, not against its list price. The charge appears on the trace and on the key's running spend.",
  "Failover is recorded per attempt: the hop that produced this text is billed, and a failed hop before it would carry a zero charge.",
  "Cache affinity is keyed on the prompt prefix. A repeat of this prefix would bill its input at the cached rate rather than the full pool rate.",
];

const estimateTokens = (text: string) => Math.max(1, Math.ceil(text.length / 4));

/** Splits a reply into word-ish slices so a simulated stream has realistic cadence. */
function* simulatedEvents(promptTokens: number): Generator<ProviderEvent> {
  const reply = SIMULATED[promptTokens % SIMULATED.length]!;
  const words = reply.split(/(?<=\s)/);
  for (const word of words) yield { type: "text", text: word };
  yield {
    type: "usage",
    promptTokens,
    completionTokens: estimateTokens(reply),
    cachedPromptTokens: 0,
  };
  yield { type: "finish", reason: "stop" };
}

/** Yields the same event stream whether the provider is real or simulated. */
async function* collect(input: GatewayInput, promptTokens: number): AsyncGenerator<ProviderEvent> {
  const { provider } = input;
  if (!provider) {
    yield* simulatedEvents(promptTokens);
    return;
  }

  const { url, init } = provider.buildRequest(input.upstreamModelId, input.request, input.config);

  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: input.signal });
  } catch (error) {
    yield {
      type: "error",
      status: 502,
      kind: "upstream_unreachable",
      message: `${provider.label} could not be reached: ${error instanceof Error ? error.message : "network error"}.`,
    };
    return;
  }

  if (!response.ok) {
    // Surface the upstream's own message: a 401 from CodeBuddy means something different from a
    // 429 from Codex, and the caller needs to know which.
    const detail = await response.text().catch(() => "");
    yield {
      type: "error",
      status: response.status,
      kind: "upstream_error",
      message: `${provider.label} returned ${response.status}: ${detail.slice(0, 300) || response.statusText}`,
    };
    return;
  }

  if (!response.body) {
    yield { type: "error", status: 502, kind: "upstream_error", message: `${provider.label} sent no body.` };
    return;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    // Some upstreams ignore `stream: true` and answer with a whole body.
    const body = await response.json().catch(() => null);
    if (body === null) {
      yield {
        type: "error",
        status: 502,
        kind: "upstream_protocol_error",
        message: `${provider.label} sent a body that is not JSON.`,
      };
      return;
    }
    yield* provider.parseResponse(body);
    return;
  }

  for await (const frame of readSse(response.body)) {
    const { events, done } = provider.parseEvent(frame.data);
    yield* events;
    if (done) return;
  }
}

/**
 * Runs one gateway request. Owns the whole lifecycle: upstream call, SSE translation, billing and
 * the trace row. The trace is written in `finally`, so a client that disconnects mid-stream still
 * leaves a record of the tokens it was served.
 */
export async function respond(input: GatewayInput): Promise<Response> {
  const { db, key, model, request, requestId } = input;
  const created = Math.floor(Date.now() / 1000);
  const startedAt = Date.now();
  const promptTokens = estimateTokens(request.messages.map((message) => message.content).join("\n"));

  let ttftMs = 0;
  let text = "";
  let reasoning = "";
  let usage: UsageTotals | null = null;
  // Anthropic reports input tokens once (message_start) and output tokens cumulatively
  // (message_delta), so events merge instead of replacing: a later frame must not zero an earlier
  // count. Every adapter in the registry reports totals, never deltas.
  const mergeUsage = (previous: UsageTotals | null, next: UsageTotals): UsageTotals => ({
    promptTokens: Math.max(previous?.promptTokens ?? 0, next.promptTokens),
    completionTokens: Math.max(previous?.completionTokens ?? 0, next.completionTokens),
    cachedPromptTokens: Math.max(previous?.cachedPromptTokens ?? 0, next.cachedPromptTokens),
  });
  let finish: "stop" | "length" | "tool_calls" | "content_filter" = "stop";
  let failure: { status: number; message: string } | null = null;
  // A caller who hangs up is not a failed hop: the upstream answered and served real tokens. It
  // must not be recorded as BLOCKED (that word means a guardrail refused the request) and the
  // tokens already delivered must still be billed.
  let aborted = false;
  let settled = false;

  async function settle() {
    if (settled) return;
    settled = true;
    // Upstream usage is trusted only upward: `message_start` reports `output_tokens: 1` and an
    // adapter with no usage data reports zeros, so a short or missing count must not under-bill.
    const tokensIn = Math.max(usage?.promptTokens ?? 0, promptTokens);
    const tokensOut = Math.max(usage?.completionTokens ?? 0, estimateTokens(text + reasoning));
    // Cached input bills at the pool rate too; the discount lives upstream, not in this table.
    // A failed hop is billed at zero, which is the rule the FAQ states: you pay for the attempt
    // that produced the completion, not for the one that failed.
    const costMicros = failure
      ? 0
      : Math.round((tokensIn * model.poolInMicros + tokensOut * model.poolOutMicros) / 1_000_000);

    // The trace and the charge are one write: a served request must never be billed without a row.
    await db.transaction(async (tx) => {
      await tx.insert(traces).values({
        id: requestId,
        time: new Date().toISOString().slice(11, 19),
        recordedAt: new Date(),
        route: input.routeName,
        modelId: model.id,
        pop: input.pop,
        ttftMs: ttftMs || Math.max(1, Date.now() - startedAt),
        tokensIn,
        tokensOut,
        costMicros,
        status: failure ? "BLOCKED" : "200 OK",
        ...(failure
          ? { note: failure.message.slice(0, 200) }
          : aborted
            ? { note: `client disconnected after ${tokensOut} tokens` }
            : {}),
      });
      await tx
        .update(apiKeys)
        .set({ spendMicros: sql`${apiKeys.spendMicros} + ${costMicros}`, lastUsed: "just now" })
        .where(eq(apiKeys.id, key.id));
    });
  }

  const headers = {
    "x-cortexgate-trace-id": requestId,
    "x-cortexgate-provider": input.provider?.id ?? "simulated",
    ...(input.provider ? {} : { "x-cortexgate-simulated": "true" }),
  };

  // Non-streaming caller: aggregate, then answer once. Keeps the [OI] contract for clients that
  // never asked for SSE, even when the upstream only streams.
  if (!request.stream) {
    // Fragments of one call arrive as a first event carrying the id and name, then argument
    // slices; anything after the first with no id continues the call before it.
    const toolCalls: { id: string; name: string; arguments: string }[] = [];
    try {
      for await (const event of collect(input, promptTokens)) {
        if (event.type === "text") text += event.text;
        else if (event.type === "reasoning") reasoning += event.text;
        else if (event.type === "usage") usage = mergeUsage(usage, event);
        else if (event.type === "finish") finish = event.reason;
        else if (event.type === "error") failure = { status: event.status, message: event.message };
        else if (event.type === "tool_call") {
          const prior = event.id ? toolCalls.find((call) => call.id === event.id) : toolCalls[toolCalls.length - 1];
          if (prior) prior.arguments += event.arguments;
          else toolCalls.push({ id: event.id, name: event.name, arguments: event.arguments });
        }
      }
    } catch (error) {
      // A client hang-up is not a failed hop; it still bills for what was delivered.
      if (input.signal.aborted) aborted = true;
      else
        failure = {
          status: 502,
          message: error instanceof Error ? error.message : "stream failed",
        };
    } finally {
      // An upstream read that throws must not skip the trace: settle on every path.
      await settle();
    }
    if (failure) {
      return Response.json(
        { error: { type: "upstream_error", message: failure.message } },
        { status: failure.status, headers },
      );
    }
    return Response.json(
      {
        id: `chatcmpl_${requestId.slice(4)}`,
        object: "chat.completion",
        created,
        model: model.id,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: text,
              ...(toolCalls.length
                ? {
                    tool_calls: toolCalls.map((call) => ({
                      id: call.id,
                      type: "function",
                      function: { name: call.name, arguments: call.arguments },
                    })),
                  }
                : {}),
            },
            finish_reason: toolCalls.length ? "tool_calls" : finish,
          },
        ],
        usage: {
          prompt_tokens: usage?.promptTokens ?? promptTokens,
          completion_tokens: usage?.completionTokens ?? estimateTokens(text + reasoning),
          total_tokens:
            (usage?.promptTokens ?? promptTokens) +
            (usage?.completionTokens ?? estimateTokens(text + reasoning)),
        },
      },
      { headers },
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (payload: string | object) => controller.enqueue(sseFrame(payload));
      const chunk = (delta: Record<string, unknown>, finishReason?: string) =>
        write(
          chatChunk({
            id: `chatcmpl_${requestId.slice(4)}`,
            created,
            model: model.id,
            delta,
            finishReason,
          }),
        );

      chunk({ role: "assistant", content: "" });

      try {
        for await (const event of collect(input, promptTokens)) {
          if (input.signal.aborted) {
            aborted = true;
            break;
          }
          switch (event.type) {
            case "text":
              if (!ttftMs) ttftMs = Math.max(1, Date.now() - startedAt);
              text += event.text;
              chunk({ content: event.text });
              break;
            case "reasoning":
              if (!ttftMs) ttftMs = Math.max(1, Date.now() - startedAt);
              reasoning += event.text;
              // [OI] clients ignore unknown delta keys; the playground renders this one.
              chunk({ reasoning_content: event.text });
              break;
            case "tool_call":
              chunk({
                tool_calls: [
                  {
                    index: 0,
                    id: event.id,
                    type: "function",
                    function: { name: event.name, arguments: event.arguments },
                  },
                ],
              });
              break;
            case "usage":
              usage = mergeUsage(usage, event);
              break;
            case "finish":
              finish = event.reason;
              break;
            case "error":
              failure = { status: event.status, message: event.message };
              chunk({ content: "" }, undefined);
              write({ error: { type: event.kind, message: event.message } });
              break;
          }
        }
        // An error frame is terminal: the caller already has the error, so no finish or usage
        // frame follows it, matching the catch branch below.
        if (failure) {
          controller.enqueue(SSE_DONE);
          return;
        }
        chunk({}, finish);
        // The usage frame carries an empty `choices`, exactly as upstreams send it.
        write({
          id: `chatcmpl_${requestId.slice(4)}`,
          object: "chat.completion.chunk",
          created,
          model: model.id,
          choices: [],
          usage: {
            prompt_tokens: usage?.promptTokens ?? promptTokens,
            completion_tokens: usage?.completionTokens ?? estimateTokens(text + reasoning),
            total_tokens:
              (usage?.promptTokens ?? promptTokens) +
              (usage?.completionTokens ?? estimateTokens(text + reasoning)),
          },
        });
        controller.enqueue(SSE_DONE);
      } catch (error) {
        if (input.signal.aborted) {
          aborted = true;
        } else {
          failure = {
            status: 502,
            message: error instanceof Error ? error.message : "stream failed",
          };
          write({ error: { type: "stream_error", message: failure.message } });
          controller.enqueue(SSE_DONE);
        }
      } finally {
        await settle().catch(() => undefined);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...headers,
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      // Stops a proxy from buffering the stream into one blob.
      "x-accel-buffering": "no",
    },
  });
}
