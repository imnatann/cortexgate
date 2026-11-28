import type { ChatRequest, ProviderAdapter, ProviderConfig, ProviderEvent } from "./types";

/**
 * One adapter covers every [OI]-compatible upstream — which is most of them. A new
 * provider of this family is a registry entry plus env vars, no new translation code.
 */

export interface OpenAiCompatOptions {
  id: string;
  label: string;
  /** Env prefix, e.g. `CODEBUDDY` reads `CODEBUDDY_BASE_URL` and `CODEBUDDY_API_KEY`. */
  envPrefix: string;
  /** Path appended to the base URL. Some upstreams mount the API under a sub-path. */
  path?: string;
  /**
   * How the upstream wants its credential. `bearer` is `Authorization: Bearer`, `api-key` is a
   * bare `Api-Key` header (DeepAI), `x-api-key` is Anthropic's convention.
   */
  auth?: "bearer" | "api-key" | "x-api-key";
  /** Static headers the upstream requires (client version, originator, beta flags). */
  staticHeaders?: Record<string, string>;
  /** Default model when the caller omits one; adapters never invent a model otherwise. */
  defaultModel?: string;
  /**
   * CodeBuddy rejects `stream: false` outright, so the adapter must always stream upstream and
   * aggregate for a non-streaming caller.
   */
  forceStream?: boolean;
  /** CodeBuddy rejects a request with no `system` message; the adapter inserts an empty one. */
  requireSystem?: boolean;
}

export function readConfig(envPrefix: string, staticHeaders?: Record<string, string>): ProviderConfig {
  return {
    baseUrl: (process.env[`${envPrefix}_BASE_URL`] ?? "").replace(/\/$/, ""),
    apiKey: process.env[`${envPrefix}_API_KEY`] ?? "",
    headers: staticHeaders,
  };
}

export function authHeaders(
  auth: OpenAiCompatOptions["auth"],
  apiKey: string,
): Record<string, string> {
  if (apiKey === "") return {};
  switch (auth) {
    case "api-key":
      return { "api-key": apiKey };
    case "x-api-key":
      return { "x-api-key": apiKey };
    default:
      return { authorization: `Bearer ${apiKey}` };
  }
}

/** Shared body builder for the Chat Completions family. */
export function openAiBody(model: string, request: ChatRequest, options?: OpenAiCompatOptions) {
  const messages = request.messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));
  if (options?.requireSystem && !messages.some((message) => message.role === "system")) {
    messages.unshift({ role: "system", content: "" });
  }
  const stream = options?.forceStream ? true : request.stream;
  return {
    model,
    messages,
    stream,
    ...(request.maxTokens === undefined ? {} : { max_tokens: request.maxTokens }),
    ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
    ...(request.topP === undefined ? {} : { top_p: request.topP }),
    // Without this most upstreams omit the usage block on streamed responses, and the trace would
    // record zero tokens for a request the caller was billed for.
    ...(stream ? { stream_options: { include_usage: true } } : {}),
  };
}

const FINISH: Record<string, ProviderEvent & { type: "finish" }> = {
  stop: { type: "finish", reason: "stop" },
  length: { type: "finish", reason: "length" },
  tool_calls: { type: "finish", reason: "tool_calls" },
  function_call: { type: "finish", reason: "tool_calls" },
  content_filter: { type: "finish", reason: "content_filter" },
};

/** Translates one Chat Completions chunk. Also used for the non-streamed body. */
export function parseOpenAiChunk(payload: unknown): ProviderEvent[] {
  const chunk = payload as {
    choices?: Array<{
      delta?: {
        content?: string | null;
        reasoning_content?: string | null;
        tool_calls?: Array<{
          index?: number;
          id?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
      message?: {
        content?: string | null;
        reasoning_content?: string | null;
        tool_calls?: Array<{
          index?: number;
          id?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
      finish_reason?: string | null;
    }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      prompt_tokens_details?: { cached_tokens?: number };
    };
  };
  const events: ProviderEvent[] = [];
  const choice = chunk.choices?.[0];

  const text = choice?.delta?.content ?? choice?.message?.content;
  if (typeof text === "string" && text !== "") events.push({ type: "text", text });

  // DeepSeek and several open-weight upstreams stream reasoning as a sibling field.
  const reasoning = choice?.delta?.reasoning_content ?? choice?.message?.reasoning_content;
  if (typeof reasoning === "string" && reasoning !== "") {
    events.push({ type: "reasoning", text: reasoning });
  }

  // Chat Completions streams a tool call as fragments keyed by `index`: the id and name arrive on
  // the first frame, the JSON arguments accumulate across the rest.
  for (const call of choice?.delta?.tool_calls ?? choice?.message?.tool_calls ?? []) {
    events.push({
      type: "tool_call",
      index: call.index ?? 0,
      id: call.id ?? "",
      name: call.function?.name ?? "",
      arguments: call.function?.arguments ?? "",
    });
  }

  if (choice?.finish_reason && FINISH[choice.finish_reason]) {
    events.push(FINISH[choice.finish_reason]!);
  }

  if (chunk.usage) {
    events.push({
      type: "usage",
      promptTokens: chunk.usage.prompt_tokens ?? 0,
      completionTokens: chunk.usage.completion_tokens ?? 0,
      cachedPromptTokens: chunk.usage.prompt_tokens_details?.cached_tokens ?? 0,
    });
  }

  return events;
}

export function createOpenAiAdapter(options: OpenAiCompatOptions): ProviderAdapter {
  const path = options.path ?? "/v1/chat/completions";
  return {
    id: options.id,
    label: options.label,
    envPrefix: options.envPrefix,
    protocol: "openai",
    config: () => readConfig(options.envPrefix, options.staticHeaders),
    buildRequest(model, request, config) {
      return {
        url: `${config.baseUrl}${path}`,
        init: {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: request.stream || options.forceStream ? "text/event-stream" : "application/json",
            ...authHeaders(options.auth, config.apiKey),
            ...options.staticHeaders,
            ...config.headers,
          },
          body: JSON.stringify(openAiBody(model, request, options)),
        },
      };
    },
    parseEvent(payload) {
      if (payload.trim() === "[DONE]") return { events: [], done: true };
      try {
        return { events: parseOpenAiChunk(JSON.parse(payload)), done: false };
      } catch {
        // A malformed frame is a protocol violation worth surfacing, not silently dropping.
        return {
          events: [
            {
              type: "error",
              status: 502,
              kind: "upstream_protocol_error",
              message: `${options.label} sent a frame that is not JSON.`,
            },
          ],
          done: true,
        };
      }
    },
    parseResponse(body) {
      return parseOpenAiChunk(body);
    },
  };
}
