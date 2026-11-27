import * as seo from "@/lib/seo";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import CopyButton from "@/components/ui/CopyButton";
import DocsSidebar from "@/components/docs/DocsSidebar";
import CodePanel from "@/components/docs/CodePanel";
import EnvSetup from "@/components/docs/EnvSetup";
import { docsSurfaces } from "@/lib/data";
import styles from "./docs.module.css";

export const metadata = seo.pageMetadata({
  title: "API documentation and quickstart",
  description:
    "Route pooled frontier models through one endpoint. Key format, billing model, the three API surfaces, combo aliases, caching, failover, and coding agent setup.",
  path: "/docs",
});

const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "TechArticle",
  headline: "Route pooled frontier models in under a minute.",
  description:
    "Route pooled frontier models through one endpoint. Key format, billing model, the three API surfaces, combo aliases, caching, failover, and coding agent setup.",
  inLanguage: "en",
  author: { "@type": "Organization", "@id": seo.absoluteUrl("/#organization") },
  datePublished: "2026-11-27",
  dateModified: "2026-11-27",
  image: seo.absoluteUrl("/opengraph-image"),
};

const HEADERS = [
  {
    name: "x-cortexgate-model",
    type: "string",
    example: "openai/gpt-5",
    detail: "The model that answered. Differs from the request when a combo fell through to a fallback step.",
  },
  {
    name: "x-cortexgate-cost-usd",
    type: "decimal",
    example: "0.00144",
    detail: "Total buyer charge for the request, computed from the token counts and the pool rate.",
  },
  {
    name: "x-cortexgate-cache-status",
    type: "enum",
    example: "hit",
    detail: "One of hit, miss, or bypass. Bypass means the request opted out of sticky caching.",
  },
  {
    name: "x-cortexgate-savings-pct",
    type: "decimal",
    example: "78.4",
    detail: "Share of the list price this request avoided, including any cached span.",
  },
];

const SURFACE_FLAGS = [
  { key: "streaming", label: "Streaming" },
  { key: "toolCalls", label: "Tool calls" },
  { key: "stickyCache", label: "Sticky cache" },
  { key: "thinkingClamp", label: "Thinking clamp" },
] as const;

export default function DocsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <SiteHeader active="/docs" />

      <main id="main">
        <div className="container">
          <div className={styles.layout}>
            <aside className={styles.sidebarCol} aria-label="Documentation contents">
              <DocsSidebar />
            </aside>

            <article className={styles.prose}>
              <header className={styles.pageHead}>
                <span className="eyebrow">Getting started / Quickstart</span>
                <h1 className={styles.pageTitle}>
                  Route pooled frontier models in under a minute.
                </h1>
                <p className="lede">
                  One endpoint speaks three APIs: chat completions, messages, and responses. Point
                  an existing SDK at it, keep your model ids, and settle per token from a prepaid
                  balance.
                </p>
                <p className="muted">Last updated 27 November 2026. Applies to gateway API v1.</p>
                <p className={styles.jump}>
                  <Link href="#code-examples" className={styles.inlineLink}>
                    Jump to the runnable examples
                  </Link>
                </p>
              </header>

              <section id="quickstart" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>First request</h2>
                  <p>
                    Three steps, no new client library. The examples in the right column run against
                    the same base URL this page documents.
                  </p>
                </div>

                <div className={styles.stepGrid}>
                  <div className={styles.stepCard}>
                    <h3 className={styles.stepTitle}>Create a key</h3>
                    <p className={styles.stepBody}>
                      Keys start with <code className={styles.inlineCode}>sk-cg-</code>. New
                      accounts open with $2 of credit, roughly 3.4M input tokens on GPT-5 at pool
                      rates.
                    </p>
                  </div>
                  <div className={styles.stepCard}>
                    <h3 className={styles.stepTitle}>Swap the base URL</h3>
                    <p className={styles.stepBody}>
                      Set{" "}
                      <code className={styles.inlineCode}>
                        https://api.cortexgate.ai/v1
                      </code>{" "}
                      on the client you already use. The SDK shape stays the same.
                    </p>
                  </div>
                  <div className={styles.stepCard}>
                    <h3 className={styles.stepTitle}>Call a model or alias</h3>
                    <p className={styles.stepBody}>
                      Use a pool id such as{" "}
                      <code className={styles.inlineCode}>openai/gpt-5</code> or a routing alias
                      such as <code className={styles.inlineCode}>combo/coding-pro</code>.
                    </p>
                  </div>
                </div>

                <h3>Three compatible API surfaces</h3>
                <div className="table-wrap">
                  <table className="table">
                    <caption className="cg-visually-hidden">
                      Feature support per API surface.
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Surface</th>
                        {SURFACE_FLAGS.map((flag) => (
                          <th scope="col" key={flag.key}>
                            {flag.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {docsSurfaces.map((surface) => (
                        <tr key={surface.path}>
                          <td className="mono">{surface.path}</td>
                          {SURFACE_FLAGS.map((flag) => {
                            const supported = surface[flag.key];
                            return (
                              <td key={flag.key}>
                                <span className={supported ? styles.yes : styles.no}>
                                  {supported ? "Yes" : "No"}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className={styles.tableNote}>
                  Thinking clamp trims reasoning tokens past the model ceiling instead of failing
                  the request. Anthropic messages has no reasoning budget to clamp, so the flag is
                  off there.
                </p>
                <p className={styles.tableNote}>
                  Reference:{" "}
                  <a
                    href="https://platform.openai.com/docs/api-reference"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    OpenAI API reference (opens in a new tab)
                  </a>{" "}
                  and{" "}
                  <a
                    href="https://docs.anthropic.com/en/api/messages"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Anthropic Messages API (opens in a new tab)
                  </a>
                  . Both links leave this site.
                </p>

                <h3>Response headers</h3>
                <div className="table-wrap">
                  <table className="table">
                    <caption className="cg-visually-hidden">
                      CortexGate response headers.
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Header</th>
                        <th scope="col">Type</th>
                        <th scope="col">Example</th>
                        <th scope="col">Meaning</th>
                      </tr>
                    </thead>
                    <tbody>
                      {HEADERS.map((header) => (
                        <tr key={header.name}>
                          <td className="mono">{header.name}</td>
                          <td>{header.type}</td>
                          <td className="mono">{header.example}</td>
                          <td>{header.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section id="authentication" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Authentication</h2>
                  <p>
                    Every request carries one bearer token. The gateway checks the token, its route
                    allowlist, and its spend cap before it picks an upstream node.
                  </p>
                </div>

                <div className={styles.snippet}>
                  <code>Authorization: Bearer sk-cg-2b6c...5d19</code>
                  <CopyButton
                    value="Authorization: Bearer sk-cg-2b6c...5d19"
                    label="Copy header"
                    variant="ghost"
                  />
                </div>

                <ul>
                  <li>
                    The full key is shown once, at creation. The console keeps the prefix only, so a
                    lost key is rotated rather than recovered.
                  </li>
                  <li>
                    A key with a hard cap returns{" "}
                    <code className={styles.inlineCode}>402 insufficient_credit</code> once it is
                    reached. No partial charge is written for a blocked request.
                  </li>
                  <li>
                    Set the zero-retention flag per key. The edge proxy then drops prompt and
                    completion bodies from memory as the response closes.
                  </li>
                </ul>
                <p>
                  Create, rotate, and cap keys in the{" "}
                  <Link href="/keys" className={styles.inlineLink}>
                    keys console
                  </Link>
                  .
                </p>
              </section>

              <section id="billing" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Pay-as-you-go billing</h2>
                  <p>
                    No subscription, no monthly minimum. You prepay credits with a card or with
                    USDC on Solana or Base, and each request settles against that balance.
                  </p>
                </div>

                <ul>
                  <li>Input and output tokens price separately at the pool rate of the model that answered.</li>
                  <li>
                    Cached tokens bill below the pool input rate. The saving is reported in{" "}
                    <code className={styles.inlineCode}>x-cortexgate-savings-pct</code>.
                  </li>
                  <li>
                    The gateway takes a platform fee per request. The remainder is credited to the
                    publisher node that served the tokens.
                  </li>
                  <li>
                    Credits are not withdrawable stored value. Unused credits are refundable under
                    the{" "}
                    <Link href="/refund-policy" className={styles.inlineLink}>
                      refund policy
                    </Link>
                    .
                  </li>
                </ul>

                <h3>One settlement</h3>
                <div className="table-wrap">
                  <table className="table">
                    <caption className="cg-visually-hidden">
                      Settlement split for a single request.
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Line</th>
                        <th scope="col">Party</th>
                        <th scope="col" className="num">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Buyer charge</td>
                        <td>Prepaid credit</td>
                        <td className="num mono">$0.00144</td>
                      </tr>
                      <tr>
                        <td>Publisher credit</td>
                        <td>Node that served 1,760 tokens</td>
                        <td className="num mono">$0.00101</td>
                      </tr>
                      <tr>
                        <td>Platform fee</td>
                        <td>CortexGate</td>
                        <td className="num mono">$0.00043</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className={styles.tableNote}>
                  Balance, rail, and settlement hash land in the{" "}
                  <Link href="/wallet" className={styles.inlineLink}>
                    credits ledger
                  </Link>{" "}
                  within the same response cycle.
                </p>
              </section>

              <section id="surface-chat" className={styles.section}>
                <div className={styles.sectionHead}>
                  <p className={styles.pathLine}>
                    <span className="mono">POST /v1/chat/completions</span>
                  </p>
                  <h2>Chat completions</h2>
                  <p>
                    The OpenAI-compatible surface. It takes the widest feature set, including
                    streaming deltas, parallel tool calls, and structured output.
                  </p>
                </div>

                <ul>
                  <li>
                    <code className={styles.inlineCode}>model</code> accepts a pool id or a combo
                    alias. Unknown ids fail with 400 before any upstream call.
                  </li>
                  <li>
                    <code className={styles.inlineCode}>stream: true</code> returns server-sent
                    events. The final chunk carries usage when you set{" "}
                    <code className={styles.inlineCode}>stream_options.include_usage</code>.
                  </li>
                  <li>
                    <code className={styles.inlineCode}>tools</code> and{" "}
                    <code className={styles.inlineCode}>tool_choice</code> pass through unchanged,
                    so a fallback step can answer the same tool schema.
                  </li>
                  <li>
                    <code className={styles.inlineCode}>response_format</code> with a JSON schema
                    rejects non-conforming output instead of returning it.
                  </li>
                </ul>
                <p>
                  Model ids for this surface are listed in the{" "}
                  <Link href="/models" className={styles.inlineLink}>
                    model orderbook
                  </Link>
                  .
                </p>
              </section>

              <section id="surface-messages" className={styles.section}>
                <div className={styles.sectionHead}>
                  <p className={styles.pathLine}>
                    <span className="mono">POST /v1/messages</span>
                  </p>
                  <h2>Messages</h2>
                  <p>
                    The Anthropic-shaped surface for clients that already speak it. Same host, no
                    path suffix.
                  </p>
                </div>

                <ul>
                  <li>
                    <code className={styles.inlineCode}>max_tokens</code> is required. The gateway
                    forwards it and never silently raises it.
                  </li>
                  <li>
                    <code className={styles.inlineCode}>system</code> stays a top-level string.
                    Content blocks inside messages are passed as sent.
                  </li>
                  <li>
                    Streaming uses named events such as{" "}
                    <code className={styles.inlineCode}>content_block_delta</code>, matching the
                    upstream protocol.
                  </li>
                  <li>
                    Reasoning models ignore thinking budgets on this surface. Use the chat surface
                    when you need clamping.
                  </li>
                </ul>
              </section>

              <section id="surface-responses" className={styles.section}>
                <div className={styles.sectionHead}>
                  <p className={styles.pathLine}>
                    <span className="mono">POST /v1/responses</span>
                  </p>
                  <h2>Responses</h2>
                  <p>
                    The item-based surface. It suits agents that replay conversation state instead
                    of resending a message array.
                  </p>
                </div>

                <ul>
                  <li>
                    <code className={styles.inlineCode}>input</code> takes a string or a list of
                    input items. <code className={styles.inlineCode}>instructions</code> replaces the
                    system message.
                  </li>
                  <li>
                    Responses return an output array with message and tool call items, plus a
                    usage block priced the same way as the chat surface.
                  </li>
                  <li>
                    <code className={styles.inlineCode}>previous_response_id</code> chains turns
                    without resending history. The chain is held in volatile memory only.
                  </li>
                </ul>
              </section>

              <section id="combos" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Server-side combos</h2>
                  <p>
                    A combo is an ordered routing policy behind one model id. The gateway picks the
                    step, so client code never holds a fallback list.
                  </p>
                </div>

                <ul>
                  <li>
                    Address it as{" "}
                    <code className={styles.inlineCode}>combo/coding-pro</code>. The response
                    reports the step that answered in{" "}
                    <code className={styles.inlineCode}>x-cortexgate-model</code>.
                  </li>
                  <li>
                    Steps run primary, then fallback 1 and 2 on rate limits, timeouts, or a 5xx from
                    the upstream node.
                  </li>
                  <li>
                    Cache policy travels with the step. A fallback with a cold cache costs more than
                    the primary it replaced, so pin the sticky cache to the step you expect to serve.
                  </li>
                </ul>
                <p>
                  Edit steps and triggers in the{" "}
                  <Link href="/combos" className={styles.inlineLink}>
                    routing studio
                  </Link>
                  .
                </p>
              </section>

              <section id="caching" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Sticky prompt caching</h2>
                  <p>
                    A cache policy pins the shared prefix of a request to one node for a window, so
                    repeated prompts read from cache instead of recomputing.
                  </p>
                </div>

                <ul>
                  <li>
                    Two windows exist: sticky 1h and sticky 15m. A shorter window costs less to hold
                    and suits chat turns that move quickly.
                  </li>
                  <li>
                    The cache key is the prefix hash plus the model. Changing the system prompt
                    starts a new entry.
                  </li>
                  <li>
                    Cache reads report as{" "}
                    <code className={styles.inlineCode}>cached_tokens</code> in usage, and the
                    saving appears in the response header.
                  </li>
                  <li>
                    Pin a request to a fresh entry by sending{" "}
                    <code className={styles.inlineCode}>cache: no-store</code> on the gateway header
                    set.
                  </li>
                </ul>
              </section>

              <section id="failover" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Auto-failover and hedging</h2>
                  <p>
                    Each pooled model has several publisher nodes behind it. The edge tracks node
                    health and reroutes before the client sees a stall.
                  </p>
                </div>

                <ul>
                  <li>
                    A 429 or 5xx from the first node reroutes to the next healthy node with the same
                    model, and the retry is not billed twice.
                  </li>
                  <li>
                    Hedging fires a second request when the first node misses its time-to-first-token
                    budget. The first usable response wins and the other is cancelled.
                  </li>
                  <li>
                    Every reroute is written to the request trace with both node ids, so a failover
                    is visible in{" "}
                    <Link href="/logs" className={styles.inlineLink}>
                      request logs
                    </Link>
                    .
                  </li>
                </ul>
              </section>

              <section id="agent-claude-code" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Coding agent setup</h2>
                  <p>
                    Anthropic-shaped clients read two environment variables. Set them once and the
                    agent routes through the gateway with your pooled key.
                  </p>
                </div>

                <EnvSetup />

                <p>
                  The token is a CortexGate key, not an upstream one. Requests bill to the same
                  ledger line as any other call on that key.
                </p>
              </section>

              <section id="agent-cursor" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Cursor and Cline</h2>
                  <p>
                    Both editors launch from a shell, so an exported variable reaches them. The
                    order matters: export first, then start the editor.
                  </p>
                </div>

                <ol>
                  <li>Add the two exports to your shell profile and reload it.</li>
                  <li>Quit the editor completely, including any background helper process.</li>
                  <li>
                    Reopen it from a terminal. A request that reaches the gateway returns{" "}
                    <code className={styles.inlineCode}>x-cortexgate-model</code> in the response.
                  </li>
                </ol>
                <p>
                  Cline can also take the same values as extension settings if you prefer not to
                  touch the shell. Use the base URL without a trailing slash.
                </p>
              </section>

              <section id="agent-aider" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>Pi and Aider</h2>
                  <p>
                    Command-line agents that accept a base URL flag need no environment at all.
                    Pass the gateway URL and the key on the command line.
                  </p>
                </div>

                <div className={styles.snippet}>
                  <code>
                    aider --openai-api-base https://api.cortexgate.ai/v1 --openai-api-key $CORTEXGATE_API_KEY
                  </code>
                  <CopyButton
                    value="aider --openai-api-base https://api.cortexgate.ai/v1 --openai-api-key $CORTEXGATE_API_KEY"
                    label="Copy command"
                    variant="ghost"
                  />
                </div>

                <p>
                  Pi reads the same two variables as the editor clients, so one profile covers every
                  agent on the machine. Model ids come from the orderbook; a combo alias works
                  anywhere a model id does.
                </p>
              </section>
            </article>

            <aside
              className={styles.panelCol}
              id="code-examples"
              aria-label="Code examples"
            >
              <CodePanel />
            </aside>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
