import type { ChatRequest, ProviderAdapter, ProviderEvent } from "./types";
import { readConfig } from "./openai";

/**
 * [OI] Responses API (`POST /v1/responses`). Codex speaks only this — `wire_api = "chat"` is
 * rejected upstream — and the stream is a named-event envelope, so the adapter keys off `event`
 * rather than sniffing `data`.
 */

const OPENAI_BETA = "responses=2026-11-01";

interface ResponsesEvent {
  type?: string;
  delta?: string;
  text?: string;
  item?: { type?: string; name?: string; call_id?: string; arguments?: string };
  response?: {
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      input_tokens_details?: { cached_tokens?: number };
    };
    status?: string;
    incomplete_details?: { reason?: string };
  };
}

const DONE: Record<string, ProviderEvent & { type: "finish" }> = {
  completed: { type: "finish", reason: "stop" },
  incomplete: { type: "finish", reason: "length" },
  failed: { type: "finish", reason: "content_filter" },
};

export function createResponsesAdapter(options: {
  id: string;
  label: string;
  envPrefix: string;
  /** Codex mounts the API under `/codex`; the public API uses `/v1`. */
  path?: string;
  /** Codex requires an account id alongside the OAuth bearer token. */
  accountIdEnv?: string;
}): ProviderAdapter {
  const path = options.path ?? "/v1/responses";

  return {
    id: options.id,
    label: options.label,
    envPrefix: options.envPrefix,
    protocol: "responses",
    config: () => {
      const config = readConfig(options.envPrefix);
      const accountId = options.accountIdEnv ? process.env[options.accountIdEnv] : undefined;
      return {
        ...config,
        headers: { ...config.headers, ...(accountId ? { "chatgpt-account-id": accountId } : {}) },
      };
    },

    buildRequest(model, request: ChatRequest, config) {
      // Responses takes a flat `input`, with `instructions` carrying the system prompt.
      const instructions = request.messages
        .filter((message) => message.role === "system")
        .map((message) => message.content)
        .join("\n\n");
      const input = request.messages
        .filter((message) => message.role !== "system")
        .map((message) => ({
          role: message.role === "assistant" ? "assistant" : "user",
          content: message.content,
        }));

      return {
        url: `${config.baseUrl}${path}`,
        init: {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: request.stream ? "text/event-stream" : "application/json",
            "openai-beta": OPENAI_BETA,
            authorization: `Bearer ${config.apiKey}`,
            ...config.headers,
          },
          body: JSON.stringify({
            model,
            input,
            stream: request.stream,
            ...(instructions === "" ? {} : { instructions }),
            ...(request.maxTokens === undefined ? {} : { max_output_tokens: request.maxTokens }),
            ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
            ...(request.topP === undefined ? {} : { top_p: request.topP }),
          }),
        },
      };
    },

    parseEvent(payload) {
      let body: ResponsesEvent;
      try {
        body = JSON.parse(payload) as ResponsesEvent;
      } catch {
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

      const events: ProviderEvent[] = [];
      switch (body.type) {
        case "response.output_text.delta":
          if (body.delta) events.push({ type: "text", text: body.delta });
          break;
        case "response.reasoning_summary_text.delta":
        case "response.reasoning_text.delta":
          if (body.delta) events.push({ type: "reasoning", text: body.delta });
          break;
        case "response.output_item.added":
          if (body.item?.type === "function_call") {
            events.push({
              type: "tool_call",
              id: body.item.call_id ?? "",
              name: body.item.name ?? "",
              arguments: body.item.arguments ?? "",
            });
          }
          break;
        case "response.completed":
        case "response.incomplete":
        case "response.failed": {
          const usage = body.response?.usage;
          if (usage) {
            events.push({
              type: "usage",
              promptTokens: usage.input_tokens ?? 0,
              completionTokens: usage.output_tokens ?? 0,
              cachedPromptTokens: usage.input_tokens_details?.cached_tokens ?? 0,
            });
          }
          const finish = DONE[body.type.slice("response.".length)];
          if (finish) events.push(finish);
          return { events, done: true };
        }
        case "error":
        case "response.error": {
          const detail = body as unknown as { error?: { message?: string; code?: string } };
          events.push({
            type: "error",
            status: 502,
            kind: detail.error?.code ?? "upstream_error",
            message: detail.error?.message ?? `${options.label} reported an error.`,
          });
          return { events, done: true };
        }
        default:
          break;
      }
      return { events, done: false };
    },

    parseResponse(body) {
      const response = body as {
        output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
        usage?: ResponsesEvent["response"] extends undefined ? never : NonNullable<ResponsesEvent["response"]>["usage"];
        status?: string;
      };
      const events: ProviderEvent[] = [];
      for (const item of response.output ?? []) {
        for (const part of item.content ?? []) {
          if (part.type === "output_text" && part.text) events.push({ type: "text", text: part.text });
        }
      }
      if (response.usage) {
        events.push({
          type: "usage",
          promptTokens: response.usage.input_tokens ?? 0,
          completionTokens: response.usage.output_tokens ?? 0,
          cachedPromptTokens: response.usage.input_tokens_details?.cached_tokens ?? 0,
        });
      }
      events.push(response.status === "incomplete"
        ? { type: "finish", reason: "length" }
        : { type: "finish", reason: "stop" });
      return events;
    },
  };
}
