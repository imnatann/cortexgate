import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { count, eq, inArray } from "drizzle-orm";
import { POST } from "../../app/api/v1/chat/completions/route.ts";
import { getDb } from "../../lib/db/queries.ts";
import { apiKeys, gatewayAccounts, gatewayProviders, traces } from "../../lib/db/schema.ts";
import { displayPrefix, hashKey } from "../../lib/db/keys.ts";
import { seal } from "../../lib/crypto.ts";

/**
 * The route end to end, in-process: key verification, provider resolution, a real upstream fetch,
 * SSE translation, the trace row and the key charge. No dev server, no mocked modules — the only
 * fake is the upstream itself.
 */

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";

const ACCOUNT_ID = "acct_e2e_cline";
const secret = `sk-cg-e2e-${randomUUID()}`;
const keyId = `key_e2e_${randomUUID().replace(/-/g, "").slice(0, 12)}`;

let upstream: Server;
let clineSnapshot: typeof gatewayProviders.$inferSelect;
const authorizations: string[] = [];
const traceIds: string[] = [];

const chunk = (delta: Record<string, unknown>, finishReason: string | null = null) =>
  `data: ${JSON.stringify({
    id: "chatcmpl_e2e",
    object: "chat.completion.chunk",
    created: 0,
    model: "e2e",
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  })}\n\n`;

const completion = (body: Record<string, unknown>, authorization = `Bearer ${secret}`) =>
  new Request("http://localhost/api/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization,
      "content-type": "application/json",
      "x-cortexgate-provider": "cline",
    },
    body: JSON.stringify(body),
  });

/** `data:` payloads in order, `[DONE]` included: the assertion is about the wire, not a helper. */
const dataFrames = (body: string) =>
  body
    .split("\n\n")
    .filter((frame) => frame.startsWith("data: "))
    .map((frame) => frame.slice("data: ".length));

const spendOf = async (id: string) => {
  const db = getDb();
  assert.ok(db);
  const [row] = await db
    .select({ spendMicros: apiKeys.spendMicros })
    .from(apiKeys)
    .where(eq(apiKeys.id, id));
  assert.ok(row);
  return row.spendMicros;
};

const traceCount = async () => {
  const db = getDb();
  assert.ok(db);
  const [row] = await db.select({ n: count() }).from(traces);
  return row?.n ?? 0;
};

before(async () => {
  if (skip) return;
  const db = getDb();
  assert.ok(db);

  upstream = createServer((request, response) => {
    authorizations.push(request.headers.authorization ?? "");
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write(chunk({ content: "Hello" }));
    response.write(chunk({ content: " from the mock" }));
    response.write(chunk({}, "stop"));
    response.write(
      `data: ${JSON.stringify({
        id: "chatcmpl_e2e",
        object: "chat.completion.chunk",
        created: 0,
        model: "e2e",
        choices: [],
        usage: { prompt_tokens: 10, completion_tokens: 41 },
      })}\n\n`,
    );
    response.end("data: [DONE]\n\n");
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const address = upstream.address();
  assert.ok(address && typeof address === "object", "mock upstream did not bind");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  // The registry is static, so the seeded row is redirected rather than a provider being invented.
  const [snapshot] = await db
    .select()
    .from(gatewayProviders)
    .where(eq(gatewayProviders.id, "cline"));
  assert.ok(snapshot, "the seed has no cline provider row");
  // A run that died before its `after` would leave the mock's URL behind; restoring that would
  // point the seeded provider at a dead port forever.
  clineSnapshot = {
    ...snapshot,
    baseUrl: /^http:\/\/127\.0\.0\.1:/.test(snapshot.baseUrl) ? "" : snapshot.baseUrl,
  };
  await db
    .update(gatewayProviders)
    .set({ baseUrl, askPct: 80, enabled: true, maxConcurrent: 8 })
    .where(eq(gatewayProviders.id, "cline"));

  await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, ACCOUNT_ID));
  await db.insert(gatewayAccounts).values({
    id: ACCOUNT_ID,
    providerId: "cline",
    label: "E2E account",
    credential: seal("e2e-cline-token"),
    refreshToken: null,
    expiresAt: null,
    status: "enabled",
    plan: "Manual",
    usageNote: "-",
    earningsMicros: 0,
    lastChecked: "-",
    createdAt: "-",
  });

  await db.insert(apiKeys).values({
    id: keyId,
    name: "e2e key",
    prefix: displayPrefix(secret),
    keyHash: hashKey(secret),
    allowedRoutes: ["All models"],
    spendMicros: 0,
    capMicros: 10_000_000,
    lastUsed: "never",
    zeroRetention: true,
    createdAt: "2026-11-28",
  });
});

after(async () => {
  const db = getDb();
  if (db) {
    if (traceIds.length > 0) await db.delete(traces).where(inArray(traces.id, traceIds));
    await db.delete(apiKeys).where(eq(apiKeys.id, keyId));
    await db.delete(gatewayAccounts).where(eq(gatewayAccounts.id, ACCOUNT_ID));
    if (clineSnapshot) {
      await db
        .update(gatewayProviders)
        .set({
          label: clineSnapshot.label,
          protocol: clineSnapshot.protocol,
          baseUrl: clineSnapshot.baseUrl,
          enabled: clineSnapshot.enabled,
          askPct: clineSnapshot.askPct,
          maxConcurrent: clineSnapshot.maxConcurrent,
          updatedAt: clineSnapshot.updatedAt,
        })
        .where(eq(gatewayProviders.id, "cline"));
    }
  }
  if (upstream) await new Promise<void>((resolve) => upstream.close(() => resolve()));
  await db?.$client.end();
});

test("streams the upstream's frames and charges the ask rate", { skip }, async () => {
  const db = getDb();
  assert.ok(db);
  const spendBefore = await spendOf(keyId);

  const response = await POST(
    completion({
      model: "anthropic/claude-3.7-sonnet",
      stream: true,
      messages: [{ role: "user", content: "hello" }],
    }),
  );

  assert.equal(response.status, 200);
  assert.ok(response.headers.get("content-type")?.startsWith("text/event-stream"));
  assert.equal(response.headers.get("x-cortexgate-provider"), "cline");
  const traceId = response.headers.get("x-cortexgate-trace-id") ?? "";
  assert.ok(traceId.startsWith("req_"), `trace id was ${traceId}`);
  traceIds.push(traceId);

  const body = await response.text();
  assert.ok(body.endsWith("data: [DONE]\n\n"), "the stream does not end with the sentinel");

  const frames = dataFrames(body);
  assert.equal(frames.at(-1), "[DONE]");
  const chunks = frames
    .slice(0, -1)
    .map((frame) => JSON.parse(frame) as {
      choices: { delta?: { content?: string }; finish_reason?: string | null }[];
      usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
    });

  assert.deepEqual(chunks[0]?.choices[0]?.delta, { role: "assistant", content: "" });
  assert.equal(
    chunks.map((entry) => entry.choices[0]?.delta?.content ?? "").join(""),
    "Hello from the mock",
  );
  assert.ok(chunks.some((entry) => entry.choices[0]?.finish_reason === "stop"));

  const usage = chunks.at(-1);
  assert.equal(usage?.choices.length, 0);
  assert.deepEqual(usage?.usage, {
    prompt_tokens: 10,
    completion_tokens: 41,
    total_tokens: 51,
  });

  const [trace] = await db.select().from(traces).where(eq(traces.id, traceId));
  assert.ok(trace, "the request left no trace");
  assert.equal(trace.tokensIn, 10);
  assert.equal(trace.tokensOut, 41);
  assert.equal(trace.costMicros, 129);
  assert.equal(trace.askPct, 80);
  assert.equal(trace.reasoningTokens, 0);
  assert.equal(trace.status, "200 OK");
  assert.equal(trace.route, "direct");
  assert.equal(trace.modelId, "anthropic/claude-3.7-sonnet");

  assert.equal(await spendOf(keyId), spendBefore + 129);
  // The credential came from the sealed database row, not from CLINE_API_KEY.
  assert.equal(authorizations.at(-1), "Bearer e2e-cline-token");
});

test("aggregates the same stream for a non-streaming caller", { skip }, async () => {
  const db = getDb();
  assert.ok(db);

  const response = await POST(
    completion({
      model: "anthropic/claude-3.7-sonnet",
      messages: [{ role: "user", content: "hello" }],
    }),
  );

  assert.equal(response.status, 200);
  assert.ok(response.headers.get("content-type")?.startsWith("application/json"));
  const traceId = response.headers.get("x-cortexgate-trace-id") ?? "";
  traceIds.push(traceId);

  const body = (await response.json()) as {
    choices: { message: { content: string } }[];
    usage: { total_tokens: number };
  };
  assert.equal(body.choices[0]?.message.content, "Hello from the mock");
  assert.equal(body.usage.total_tokens, 51);

  const [trace] = await db.select().from(traces).where(eq(traces.id, traceId));
  assert.ok(trace);
  assert.equal(trace.costMicros, 129);
});

test("rejects an unknown key without recording a trace", { skip }, async () => {
  const before = await traceCount();

  const response = await POST(
    completion(
      { model: "anthropic/claude-3.7-sonnet", messages: [{ role: "user", content: "hello" }] },
      "Bearer sk-cg-not-a-real-key",
    ),
  );

  assert.equal(response.status, 401);
  assert.equal(await traceCount(), before);
});

test("rejects an unknown model", { skip }, async () => {
  const response = await POST(
    completion({ model: "no/such-model", messages: [{ role: "user", content: "hello" }] }),
  );

  assert.equal(response.status, 404);
  const body = (await response.json()) as { error: { type: string } };
  assert.equal(body.error.type, "invalid_request_error");
});
