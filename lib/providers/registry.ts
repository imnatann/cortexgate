import { createAnthropicAdapter } from "./anthropic";
import { createOpenAiAdapter } from "./openai";
import { createResponsesAdapter } from "./responses";
import type { ProviderAdapter } from "./types";

/**
 * One entry per upstream the gateway can speak. Adding a provider is: write an adapter file (or
 * reuse `createOpenAiAdapter` when the upstream is Chat-Completions-shaped), add a line here, set
 * two env vars. Nothing else in the app changes — the route only ever sees `ProviderAdapter`.
 *
 * Region splits get separate ids rather than a flag: CodeBuddy's CN and international editions are
 * different hosts, credentials and model pools, so a request routed to the wrong one fails in a way
 * no retry can fix.
 */
export const PROVIDERS: ProviderAdapter[] = [
  createOpenAiAdapter({
    id: "codebuddy",
    label: "CodeBuddy",
    envPrefix: "CODEBUDDY",
    path: "/v2/chat/completions",
    auth: "bearer",
    // CodeBuddy rejects stream:false and requires a system message; both are upstream hard rules.
    forceStream: true,
    requireSystem: true,
  }),
  createOpenAiAdapter({
    id: "codebuddy-cn",
    label: "CodeBuddy CN",
    envPrefix: "CODEBUDDY_CN",
    path: "/v2/chat/completions",
    auth: "bearer",
    forceStream: true,
    requireSystem: true,
  }),
  createOpenAiAdapter({
    id: "deepaicode",
    label: "DeepAICode",
    envPrefix: "DEEPAICODE",
    path: "/deepai_code/chat/completions",
    // DeepAI sends the credential as a bare `Api-Key` header, not a bearer token.
    auth: "api-key",
  }),
  createOpenAiAdapter({
    id: "cline",
    label: "Cline",
    envPrefix: "CLINE",
    // CLINE_BASE_URL=https://api.cline.bot/api/v1
    path: "/chat/completions",
  }),
  createResponsesAdapter({
    id: "codex",
    label: "Codex",
    envPrefix: "CODEX",
    // Consumer Codex mounts under /codex; set CODEX_BASE_URL to the API host and keep this path.
    path: "/responses",
    accountIdEnv: "CODEX_ACCOUNT_ID",
  }),
  createAnthropicAdapter({
    id: "claude",
    label: "Claude",
    envPrefix: "CLAUDE",
  }),
];

export const PROVIDER_IDS = PROVIDERS.map((provider) => provider.id);

export function getProvider(id: string): ProviderAdapter | undefined {
  return PROVIDERS.find((provider) => provider.id === id);
}

/** A provider is usable only when it has both a base URL and a credential. */
export function isConfigured(provider: ProviderAdapter): boolean {
  const config = provider.config();
  return config.baseUrl !== "" && config.apiKey !== "";
}

/**
 * Which upstream answers this request.
 *
 * Explicit beats implicit: an `x-cortexgate-provider` header, then `CORTEXGATE_PROVIDER`, then the
 * single configured provider when there is exactly one. Anything ambiguous returns `null` so the
 * caller gets a simulated reply rather than a request sent to a guessed upstream.
 */
export function resolveProvider(explicit?: string | null): ProviderAdapter | null {
  const wanted = (explicit ?? process.env.CORTEXGATE_PROVIDER ?? "").trim().toLowerCase();
  if (wanted !== "") {
    const found = getProvider(wanted);
    return found && isConfigured(found) ? found : null;
  }
  const configured = PROVIDERS.filter(isConfigured);
  return configured.length === 1 ? configured[0]! : null;
}

/**
 * The model string an upstream expects. A caller may address `codex/gpt-5.5` to pin both provider
 * and model; the prefix is stripped when it names a provider, otherwise the id is passed through so
 * vendor-qualified ids such as `anthropic/claude-3.7-sonnet` survive intact.
 */
export function upstreamModel(requested: string, provider: ProviderAdapter): string {
  const slash = requested.indexOf("/");
  if (slash === -1) return requested;
  const head = requested.slice(0, slash).toLowerCase();
  return head === provider.id ? requested.slice(slash + 1) : requested;
}
