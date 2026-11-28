import type { ChatRequest, ProviderAdapter, ProviderEvent } from "./types";
import { readConfig } from "./openai";

/**
 * Anthropic Messages (`POST /v1/messages`). Differs from Chat Completions in three ways that a
 * translator must handle: `system` is a top-level field, `max_tokens` is required, and the stream
 * is an envelope of typed events rather than repeated chunks.
 */

const ANTHROPIC_VERSION = "2023-06-01";

interface AnthropicBody {
  type?: string;
  index?: number;
  delta?: { type?: string; text?: string; partial_json?: string; stop_reason?: string | null };
  message?: { usage?: AnthropicUsage };
  usage?: AnthropicUsage;
  content_block?: { type?: string; id?: string; name?: string; input?: unknown };
}

interface AnthropicUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
}

function usageEvent(usage: AnthropicUsage | undefined): ProviderEvent[] {
  if (!usage) return [];
  return [
    {
      type: "usage",
      promptTokens: usage.input_tokens ?? 0,
      completionTokens: usage.output_tokens ?? 0,
      cachedPromptTokens: usage.cache_read_input_tokens ?? 0,
    },
  ];
}

const STOP: Record<string, ProviderEvent & { type: "finish" }> = {
  end_turn: { type: "finish", reason: "stop" },
  stop_sequence: { type: "finish", reason: "stop" },
  max_tokens: { type: "finish", reason: "length" },
  tool_use: { type: "finish", reason: "tool_calls" },
};

export function createAnthropicAdapter(options: {
  id: string;
  label: string;
  envPrefix: string;
  /** [CC] pins a beta flag on OAuth bearer tokens; API keys do not need it. */
  beta?: string;
}): ProviderAdapter {
  return {
    id: options.id,
    label: options.label,
    envPrefix: options.envPrefix,
    protocol: "anthropic",
    config: () => readConfig(options.envPrefix),

    buildRequest(model, request: ChatRequest, config) {
      const system = request.messages
        .filter((message) => message.role === "system")
        .map((message) => message.content)
        .join("\n\n");
      const messages = request.messages
        .filter((message) => message.role !== "system")
        .map((message) => ({ role: message.role === "assistant" ? "assistant" : "user", content: message.content }));

      return {
        url: `${config.baseUrl}/v1/messages`,
        init: {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: request.stream ? "text/event-stream" : "application/json",
            "anthropic-version": ANTHROPIC_VERSION,
            ...(options.beta ? { "anthropic-beta": options.beta } : {}),
            // Anthropic accepts either header; a bare key goes on x-api-key.
            ...(config.apiKey.startsWith("sk-ant-")
              ? { "x-api-key": config.apiKey }
              : { authorization: `Bearer ${config.apiKey}` }),
          },
          body: JSON.stringify({
            model,
            max_tokens: request.maxTokens ?? 1024,
            stream: request.stream,
            ...(system === "" ? {} : { system }),
            messages,
            ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
            ...(request.topP === undefined ? {} : { top_p: request.topP }),
          }),
        },
      };
    },

    parseEvent(payload) {
      let body: AnthropicBody;
      try {
        body = JSON.parse(payload) as AnthropicBody;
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
        case "message_start":
          events.push(...usageEvent(body.message?.usage));
          break;
        case "content_block_start":
          if (body.content_block?.type === "tool_use") {
            // Input arrives later as `input_json_delta` fragments; the start frame carries `{}`.
            events.push({
              type: "tool_call",
              id: body.content_block.id ?? "",
              name: body.content_block.name ?? "",
              arguments: "",
              index: body.index,
            });
          }
          break;
        case "content_block_delta":
          if (body.delta?.type === "text_delta" && body.delta.text) {
            events.push({ type: "text", text: body.delta.text });
          } else if (body.delta?.type === "thinking_delta" && body.delta.text) {
            events.push({ type: "reasoning", text: body.delta.text });
          } else if (body.delta?.type === "input_json_delta" && body.delta.partial_json) {
            // Continuation of the tool call opened at this block index.
            events.push({
              type: "tool_call",
              id: "",
              name: "",
              arguments: body.delta.partial_json,
              index: body.index,
            });
          }
          break;
        case "message_delta":
          events.push(...usageEvent(body.usage));
          if (body.delta?.stop_reason && STOP[body.delta.stop_reason]) {
            events.push(STOP[body.delta.stop_reason]!);
          }
          break;
        case "message_stop":
          return { events, done: true };
        case "error": {
          const detail = body as unknown as { error?: { type?: string; message?: string } };
          events.push({
            type: "error",
            status: 502,
            kind: detail.error?.type ?? "upstream_error",
            message: detail.error?.message ?? `${options.label} reported an error.`,
          });
          return { events, done: true };
        }
        default:
          // `ping` and future event types carry nothing the gateway can bill or forward.
          break;
      }
      return { events, done: false };
    },

    parseResponse(body) {
      const message = body as {
        content?: Array<{ type?: string; text?: string }>;
        usage?: AnthropicUsage;
        stop_reason?: string;
      };
      const events: ProviderEvent[] = [];
      for (const block of message.content ?? []) {
        if (block.type === "text" && block.text) events.push({ type: "text", text: block.text });
      }
      events.push(...usageEvent(message.usage));
      if (message.stop_reason && STOP[message.stop_reason]) events.push(STOP[message.stop_reason]!);
      return events;
    },
  };
}
