/**
 * The gateway speaks [OI] Chat Completions to its callers. Every upstream is different, so each
 * one is wrapped by an adapter that does exactly three things: build the upstream request, turn the
 * upstream stream into `ProviderEvent`s, and report what it billed. Nothing else in the app knows
 * an upstream's URL, headers or SSE vocabulary.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stream: boolean;
}

/** What the caller sees on the way back. One type, so the SSE writer has one shape to emit. */
export type ProviderEvent =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "tool_call"; id: string; name: string; arguments: string; index?: number }
  | { type: "usage"; promptTokens: number; completionTokens: number; cachedPromptTokens: number }
  | { type: "finish"; reason: "stop" | "length" | "tool_calls" | "content_filter" }
  | { type: "error"; status: number; kind: string; message: string };

export interface ProviderConfig {
  /** Empty when the provider is not configured; the registry then reports it as unavailable. */
  baseUrl: string;
  apiKey: string;
  /** Extra headers an upstream demands (client version, originator, beta flags). */
  headers?: Record<string, string>;
}

export interface ProviderAdapter {
  /** Registry key, also the `provider` value used in model ids and logs. */
  id: string;
  /** Shown on /status and in the 503 body when a request needs an unconfigured upstream. */
  label: string;
  /** Env prefix, e.g. `CODEBUDDY` for `CODEBUDDY_BASE_URL` and `CODEBUDDY_API_KEY`. */
  envPrefix: string;
  /** Upstream protocol family, so operators can see at a glance which translator runs. */
  protocol: "openai" | "anthropic" | "responses" | "bespoke";
  /** Read from env on every call so a restart is not needed to change credentials. */
  config(): ProviderConfig;
  /**
   * Build the upstream HTTP request. `model` is the upstream model id, already stripped of the
   * provider prefix by the router. Implementations must set `stream` per `request.stream`.
   */
  buildRequest(model: string, request: ChatRequest, config: ProviderConfig): {
    url: string;
    init: RequestInit;
  };
  /**
   * Translate one SSE frame's `data:` payload (already de-framed) into zero or more events.
   * Returning `[]` is normal: upstreams send keep-alives, pings and envelope events.
   * `done` marks the sentinel (`[DONE]` or a terminal event) so the caller can stop reading.
   */
  parseEvent(payload: string): { events: ProviderEvent[]; done: boolean };
  /**
   * Non-streaming path: turn a whole JSON body into the same events, so the writer has one code
   * path. Adapters that only speak SSE can build a synthetic event list.
   */
  parseResponse(body: unknown): ProviderEvent[];
}

export class ProviderUnavailable extends Error {
  constructor(
    readonly providerId: string,
    message: string,
  ) {
    super(message);
    this.name = "ProviderUnavailable";
  }
}
