import { eq, sql } from "drizzle-orm";
import { upstreamBreakers } from "@/lib/circuit-breaker";
import { apiKeys, traces } from "@/lib/db/schema";
import { type getDb } from "@/lib/db/queries";
import { getRuntimeEnv, getStagingUpstreamMode, isStaging, isUpstreamHostAllowedInStaging } from "@/lib/env";
import { logStructured, recordGatewayOutcome, recordLatency } from "@/lib/observability";
import { enqueueJob } from "@/lib/queue";
import { costMicros, type Price } from "./billing";
import { acquireDistributed } from "./concurrency";
import { chatChunk, readSse, SSE_DONE, sseFrame } from "./sse";
import { scheduleGatewayDrain } from "./workers";
import type { ChatRequest, ProviderAdapter, ProviderConfig, ProviderEvent } from "./types";

type Db = NonNullable<ReturnType<typeof getDb>>;
const DEFAULT_UPSTREAM_TIMEOUT_MS = Number(process.env.CORTEXGATE_UPSTREAM_TIMEOUT_MS ?? 30_000);

export interface FailoverTarget {
  provider: ProviderAdapter;
  config: ProviderConfig;
  upstreamModelId: string;
  /** The fallback's own ceiling: it absorbs a primary outage, not the primary's slack. */
  maxConcurrent: number;
  model: BillingModel;
  price: Price;
  accountId?: string | null;
  accountLabel?: string | null;
  egressIpId?: string | null;
  egressIpLabel?: string | null;
  egressDispatcher?: unknown;
}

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
  userId?: string | null;
  /** The row the trace names; a failover replaces it with the fallback's. */
  model: BillingModel;
  /** gateway_providers.id, null when the request is simulated. */
  providerId: string | null;
  accountId?: string | null;
  accountLabel?: string | null;
  egressIpId?: string | null;
  egressIpLabel?: string | null;
  egressDispatcher?: unknown;
  routeName: string;
  pop: string;
  provider: ProviderAdapter | null;
  /** Resolved upstream config, from the database when a row exists, else env. */
  config: ProviderConfig;
  upstreamModelId: string;
  request: ChatRequest;
  requestId: string;
  signal: AbortSignal;
  price: Price;
  /** Per-model serving flag; a disabled model refuses the request before any upstream call. */
  serving: boolean;
  /** Pre-flight quota reservation committed atomically in settle(). */
  reservedMicros?: number;
  /** Speculative hedge deadline (ms) before aborting slow primary and falling over. */
  hedgeMs?: number;
  /** Called exactly once when the request settles, whichever way it ends. */
  onRelease: () => void | Promise<void>;
  failover?: FailoverTarget;
  /** Ordered chain of all configured healthy fallbacks (positions 1..N). */
  failoverChain?: FailoverTarget[];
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
async function* collect(
  provider: ProviderAdapter | null,
  config: ProviderConfig,
  upstreamModelId: string,
  request: ChatRequest,
  signal: AbortSignal,
  promptTokens: number,
  hedgeMs?: number,
  egressDispatcher?: unknown,
): AsyncGenerator<ProviderEvent> {
  if (!provider) {
    yield* simulatedEvents(promptTokens);
    return;
  }

  const { url, init } = provider.buildRequest(upstreamModelId, request, config);
  const stagingGuard = isUpstreamHostAllowedInStaging(url);
  if (!stagingGuard.allowed) {
    if (stagingGuard.mode === "simulated") {
      yield* simulatedEvents(promptTokens);
      return;
    }
    yield {
      type: "error",
      status: 503,
      kind: "staging_upstream_blocked",
      message: stagingGuard.reason ?? "Blocked by staging upstream allowlist policy.",
    };
    return;
  }

  if (!upstreamBreakers.canPass(provider.id)) {
    yield {
      type: "error",
      status: 503,
      kind: "circuit_open",
      message: `${provider.label} circuit breaker is OPEN after repeated failures.`,
    };
    return;
  }
  const timeoutMs = Math.max(1_000, DEFAULT_UPSTREAM_TIMEOUT_MS);
  const hedgeController = new AbortController();
  let timedOutReason: string | null = null;
  const hedgeTimer =
    hedgeMs && hedgeMs > 0
      ? setTimeout(() => {
          timedOutReason = `hedged after ${hedgeMs}ms`;
          hedgeController.abort();
        }, hedgeMs)
      : null;

  const combinedSignal = AbortSignal.any([
    signal,
    AbortSignal.timeout(timeoutMs),
    hedgeController.signal,
  ]);
  const startedAt = performance.now();

  let response: Response;
  try {
    const fetchInit = {
      ...init,
      signal: combinedSignal,
      ...(egressDispatcher ? { dispatcher: egressDispatcher } : {}),
    } as RequestInit;
    response = await fetch(url, fetchInit);
  } catch (error) {
    if (hedgeTimer) clearTimeout(hedgeTimer);
    if (signal.aborted) {
      throw error;
    }
    const reason =
      timedOutReason ??
      (error instanceof Error && error.name === "TimeoutError"
        ? `upstream timed out after ${timeoutMs}ms`
        : error instanceof Error
          ? error.message
          : "network error");
    upstreamBreakers.recordFailure(provider.id, reason);
    yield {
      type: "error",
      status: 502,
      kind: timedOutReason ? "hedge_timeout" : "upstream_unreachable",
      message: `${provider.label} could not be reached: ${reason}.`,
    };
    return;
  }

  if (!response.ok) {
    if (hedgeTimer) clearTimeout(hedgeTimer);
    // Surface the upstream's own message: a 401 from CodeBuddy means something different from a
    // 429 from Codex, and the caller needs to know which.
    const detail = await response.text().catch(() => "");
    const message = `${provider.label} returned ${response.status}: ${detail.slice(0, 300) || response.statusText}`;
    if (response.status >= 500) {
      upstreamBreakers.recordFailure(provider.id, message);
    }
    yield {
      type: "error",
      status: response.status,
      kind: "upstream_error",
      message,
    };
    return;
  }

  if (!response.body) {
    if (hedgeTimer) clearTimeout(hedgeTimer);
    upstreamBreakers.recordFailure(provider.id, "empty body");
    yield { type: "error", status: 502, kind: "upstream_error", message: `${provider.label} sent no body.` };
    return;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    if (hedgeTimer) clearTimeout(hedgeTimer);
    recordLatency("upstream_ms", performance.now() - startedAt);
    // Some upstreams ignore `stream: true` and answer with a whole body.
    const body = await response.json().catch(() => null);
    if (body === null) {
      upstreamBreakers.recordFailure(provider.id, "invalid JSON body");
      yield {
        type: "error",
        status: 502,
        kind: "upstream_protocol_error",
        message: `${provider.label} sent a body that is not JSON.`,
      };
      return;
    }
    upstreamBreakers.recordSuccess(provider.id);
    yield* provider.parseResponse(body);
    return;
  }

  let firstFrame = false;
  try {
    for await (const frame of readSse(response.body)) {
      if (!firstFrame) {
        firstFrame = true;
        if (hedgeTimer) clearTimeout(hedgeTimer);
        recordLatency("upstream_ms", performance.now() - startedAt);
        upstreamBreakers.recordSuccess(provider.id);
      }
      const { events, done } = provider.parseEvent(frame.data);
      yield* events;
      if (done) return;
    }
    if (!firstFrame) {
      upstreamBreakers.recordSuccess(provider.id);
    }
  } catch (error) {
    if (signal.aborted) throw error;
    const message = timedOutReason ?? (error instanceof Error ? error.message : "stream aborted");
    upstreamBreakers.recordFailure(provider.id, message);
    yield {
      type: "error",
      status: 502,
      kind: timedOutReason ? "hedge_timeout" : "upstream_error",
      message: `${provider.label} stream failed: ${message}`,
    };
  } finally {
    if (hedgeTimer) clearTimeout(hedgeTimer);
  }
}

/**
 * Yields the primary's events, and on an upstream error or hedge timeout walks every
 * remaining healthy hop in the combo's ordered failover chain.
 */
async function* serve(
  input: GatewayInput,
  promptTokens: number,
  billed: {
    model: BillingModel;
    price: Price;
    providerId: string | null;
    accountId: string | null;
    accountLabel: string | null;
    egressIpId: string | null;
    egressIpLabel: string | null;
  },
  outcome: { failoverNote: string | null; rateLimitedAccountIds: Set<string> },
  effectiveSignal: AbortSignal,
): AsyncGenerator<ProviderEvent> {
  const { db, request } = input;
  const chain =
    input.failoverChain && input.failoverChain.length > 0
      ? input.failoverChain
      : input.failover
        ? [input.failover]
        : [];
  const primary = collect(
    input.provider,
    input.config,
    input.upstreamModelId,
    request,
    effectiveSignal,
    promptTokens,
    chain.length > 0 ? input.hedgeMs : undefined,
    input.egressDispatcher,
  );

  for await (const event of primary) {
    if (event.type === "error" && event.status === 429 && input.accountId) {
      outcome.rateLimitedAccountIds.add(input.accountId);
    }
    if (event.type !== "error" || chain.length === 0 || effectiveSignal.aborted) {
      yield event;
      continue;
    }

    // Only failover on transient upstream/circuit/timeout errors, not caller auth/400 rejections.
    if (event.status >= 400 && event.status < 429 && event.status !== 408) {
      yield event;
      return;
    }

    for (const fallback of chain) {
      if (!upstreamBreakers.canPass(fallback.provider.id)) continue;
      const releaseFallback = await acquireDistributed(
        db,
        fallback.provider.id,
        fallback.maxConcurrent,
      );
      if (releaseFallback === null) continue;

      let failed = false;
      try {
        for await (const next of collect(
          fallback.provider,
          fallback.config,
          fallback.upstreamModelId,
          request,
          effectiveSignal,
          promptTokens,
          undefined,
          fallback.egressDispatcher,
        )) {
          if (next.type === "error") {
            if (next.status === 429 && fallback.accountId) {
              outcome.rateLimitedAccountIds.add(fallback.accountId);
            }
            failed = true;
            break;
          }
          billed.model = fallback.model;
          billed.price = fallback.price;
          billed.providerId = fallback.provider.id;
          billed.accountId = fallback.accountId ?? null;
          billed.accountLabel = fallback.accountLabel ?? null;
          billed.egressIpId = fallback.egressIpId ?? null;
          billed.egressIpLabel = fallback.egressIpLabel ?? null;
          yield next;
        }
      } finally {
        await releaseFallback();
      }

      if (!failed) {
        outcome.failoverNote = `primary failed (${event.kind}): ${event.message.slice(0, 180)}`;
        return;
      }
    }

    // All fallbacks were saturated, open-circuit, or failed: return primary error cleanly.
    yield event;
    return;
  }
}

/**
 * Runs one gateway request. Owns the whole lifecycle: upstream call, SSE translation, billing and
 * the trace row. The trace is written in `finally`, so a client that disconnects mid-stream still
 * leaves a record of the tokens it was served.
 */
export async function respond(input: GatewayInput): Promise<Response> {
  const { db, key, request, requestId } = input;
  const created = Math.floor(Date.now() / 1000);
  const startedAt = Date.now();
  const promptTokens = estimateTokens(request.messages.map((message) => message.content).join("\n"));

  const streamAbort = new AbortController();
  const effectiveSignal = AbortSignal.any([input.signal, streamAbort.signal]);

  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    await input.onRelease();
  };

  // The hop that answers is the hop that bills: failover replaces model, price, provider, and egress IP.
  const billed = {
    model: input.model,
    price: input.price,
    providerId: input.providerId,
    accountId: input.accountId ?? null,
    accountLabel: input.accountLabel ?? null,
    egressIpId: input.egressIpId ?? null,
    egressIpLabel: input.egressIpLabel ?? null,
  };

  const runtimeEnv = getRuntimeEnv();
  const upstreamMode = getStagingUpstreamMode(runtimeEnv);
  const stagingSimulated = isStaging(runtimeEnv) && upstreamMode === "simulated";

  const headers = () => ({
    "x-cortexgate-trace-id": requestId,
    "x-cortexgate-env": runtimeEnv,
    "x-cortexgate-upstream-mode": upstreamMode,
    // The provider that actually served: a failover rewrites this before the body is written.
    "x-cortexgate-provider": billed.providerId ?? "simulated",
    ...(billed.providerId && !stagingSimulated ? {} : { "x-cortexgate-simulated": "true" }),
  });

  // A disabled model never reaches an upstream, so it leaves no trace: nothing was attempted.
  if (!input.serving) {
    await release();
    recordGatewayOutcome({ status: 503 });
    return Response.json(
      {
        error: {
          type: "model_disabled",
          message: `${input.model.id} is not serving. Enable it on /providers.`,
        },
      },
      { status: 503, headers: headers() },
    );
  }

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
  const outcome: { failoverNote: string | null; rateLimitedAccountIds: Set<string> } = {
    failoverNote: null,
    rateLimitedAccountIds: new Set<string>(),
  };

  async function settle() {
    if (settled) return;
    settled = true;
    try {
      // Upstream usage is trusted only upward: `message_start` reports `output_tokens: 1` and an
      // adapter with no usage data reports zeros, so a short or missing count must not under-bill.
      const tokensIn = Math.max(usage?.promptTokens ?? 0, promptTokens);
      const tokensOut = Math.max(usage?.completionTokens ?? 0, estimateTokens(text + reasoning));
      // A failed hop is billed at zero, which is the rule the FAQ states: you pay for the attempt
      // that produced the completion, not for the one that failed.
      const charge = failure ? 0 : costMicros(billed.price, tokensIn, tokensOut);

      // The trace and atomic quota finalize run in one short transaction; secondary
      // provider rollups go through the transactional outbox queue (`background_jobs`).
      await db.transaction(async (tx) => {
        await tx.insert(traces).values({
          id: requestId,
          time: new Date().toISOString().slice(11, 19),
          recordedAt: new Date(),
          route: input.routeName,
          modelId: billed.model.id,
          pop: input.pop,
          ttftMs: ttftMs || Math.max(1, Date.now() - startedAt),
          tokensIn,
          tokensOut,
          costMicros: charge,
          // Reasoning is counted, never stored: the product promises zero retention of model output.
          reasoningTokens: Math.max(0, Math.ceil(reasoning.length / 4)),
          askPct: billed.price.askPct,
          status: failure ? "BLOCKED" : outcome.failoverNote ? "FAILOVER" : "200 OK",
          userId: input.userId ?? null,
          egressIpId: billed.egressIpId ?? null,
          egressIpLabel: billed.egressIpLabel ?? null,
          accountLabel: billed.accountLabel ?? null,
          ...(failure
            ? { note: failure.message.slice(0, 200) }
            : outcome.failoverNote
              ? { note: outcome.failoverNote }
              : aborted
                ? { note: `client disconnected after ${tokensOut} tokens` }
                : stagingSimulated
                  ? { note: "[staging:simulated] upstream intercepted locally" }
                  : {}),
        });
        await tx
          .update(apiKeys)
          .set({
            spendMicros: sql`${apiKeys.spendMicros} + ${charge}`,
            reservedMicros: sql`GREATEST(0, ${apiKeys.reservedMicros} - ${input.reservedMicros ?? 0})`,
            lastUsed: "just now",
          })
          .where(eq(apiKeys.id, key.id));

        const servingProvider = billed.providerId;
        if (servingProvider) {
          await enqueueJob(tx, {
            id: `rollup:${requestId}`,
            topic: "provider.rollup",
            payload: {
              providerId: servingProvider,
              modelId: billed.model.id,
              chargeMicros: charge,
              tokens: tokensIn + tokensOut,
              cachedTokens: usage?.cachedPromptTokens ?? 0,
            },
          });
        }

        if (billed.accountId) {
          await enqueueJob(tx, {
            id: `acct_usage:${requestId}:${billed.accountId}`,
            topic: "account.usage",
            payload: {
              accountId: billed.accountId,
              is429: failure?.status === 429,
            },
          });
        }

        for (const rlAccountId of outcome.rateLimitedAccountIds) {
          if (rlAccountId === billed.accountId && failure?.status === 429) continue;
          await enqueueJob(tx, {
            id: `acct_usage:${requestId}:${rlAccountId}:rl`,
            topic: "account.usage",
            payload: {
              accountId: rlAccountId,
              is429: true,
            },
          });
        }
      });

      if (billed.providerId || billed.accountId || outcome.rateLimitedAccountIds.size > 0) {
        scheduleGatewayDrain(db);
      }

      const totalMs = Math.max(1, Date.now() - startedAt);
      const httpStatus = failure ? failure.status : 200;
      recordLatency("gateway_total_ms", totalMs);
      if (ttftMs > 0) recordLatency("gateway_ttft_ms", ttftMs);
      recordGatewayOutcome({
        status: httpStatus,
        failover: Boolean(outcome.failoverNote),
        circuitOpen: failure?.status === 503,
      });
      logStructured(failure ? "warn" : "info", "gateway.request.settled", {
        requestId,
        userId: input.userId ?? null,
        route: input.routeName,
        modelId: billed.model.id,
        providerId: billed.providerId ?? "simulated",
        accountId: billed.accountId,
        egressIpId: billed.egressIpId,
        status: httpStatus,
        ttftMs,
        totalMs,
        tokensIn,
        tokensOut,
        failover: Boolean(outcome.failoverNote),
      });
    } finally {
      await release();
    }
  }

  // Non-streaming caller: aggregate, then answer once. Keeps the [OI] contract for clients that
  // never asked for SSE, even when the upstream only streams.
  if (!request.stream) {
    // Fragments of one call arrive as a first event carrying the id and name, then argument
    // slices; anything after the first with no id continues the call before it.
    const toolCalls: { id: string; name: string; arguments: string }[] = [];
    try {
      for await (const event of serve(input, promptTokens, billed, outcome, effectiveSignal)) {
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
      if (effectiveSignal.aborted) aborted = true;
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
        { status: failure.status, headers: headers() },
      );
    }
    return Response.json(
      {
        id: `chatcmpl_${requestId.slice(4)}`,
        object: "chat.completion",
        created,
        model: billed.model.id,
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
      { headers: headers() },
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
            model: billed.model.id,
            delta,
            finishReason,
          }),
        );

      chunk({ role: "assistant", content: "" });

      // Parallel calls stream as interleaved fragments keyed by `index`; each keeps its own slot so
      // the client can rebuild them, and the id/name ride only the frame that opens a call.
      const toolCalls = new Map<number, { id: string; name: string; arguments: string }>();

      try {
        for await (const event of serve(input, promptTokens, billed, outcome, effectiveSignal)) {
          if (effectiveSignal.aborted) {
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
            case "tool_call": {
              const index = event.index ?? 0;
              const call = toolCalls.get(index);
              if (call) {
                call.arguments += event.arguments;
                chunk({
                  tool_calls: [
                    { index, type: "function", function: { arguments: event.arguments } },
                  ],
                });
              } else {
                toolCalls.set(index, { id: event.id, name: event.name, arguments: event.arguments });
                chunk({
                  tool_calls: [
                    {
                      index,
                      id: event.id,
                      type: "function",
                      function: { name: event.name, arguments: event.arguments },
                    },
                  ],
                });
              }
              break;
            }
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
          model: billed.model.id,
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
    cancel() {
      aborted = true;
      streamAbort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      // Headers are flushed before the first upstream event, so a mid-stream failover cannot rename
      // them; the chunk bodies carry the model that actually served.
      ...headers(),
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      // Stops a proxy from buffering the stream into one blob.
      "x-accel-buffering": "no",
    },
  });
}
