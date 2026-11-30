import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  assertDatabaseMatchesEnv,
  checkStagingSecretHygiene,
  evaluateEnvironmentGuardrails,
  getRuntimeEnv,
  getStagingApiKeyPrefix,
  getStagingMaxAdminAdjustUsd,
  getStagingMaxDepositUsd,
  getStagingUpstreamMode,
  isKeyRejectedByEnvironment,
  isRequireDatabaseEnabled,
  isUpstreamHostAllowedInStaging,
  verifyStagingBasicAuthHeader,
} from "../lib/env.ts";
import { newKeySecret, verifyKey } from "../lib/db/keys.ts";
import { SESSION_COOKIE, signSession } from "../lib/auth.ts";
import robotsExport from "../app/robots.ts";
const callRobots = () =>
  typeof robotsExport === "function"
    ? robotsExport()
    : (robotsExport as unknown as { default: () => ReturnType<typeof robotsExport> }).default();
import { GET as healthGet } from "../app/api/health/route.ts";
import { proxy } from "../proxy.ts";

function withEnv(vars: Record<string, string | undefined>, fn: () => void | Promise<void>) {
  const previous = new Map<string, string | undefined>();
  for (const [key, val] of Object.entries(vars)) {
    previous.set(key, process.env[key]);
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
  const restore = () => {
    for (const [key, val] of previous.entries()) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  };
  try {
    const out = fn();
    if (out && typeof (out as Promise<void>).then === "function") {
      return (out as Promise<void>).finally(restore);
    }
    restore();
    return out;
  } catch (error) {
    restore();
    throw error;
  }
}

test("getRuntimeEnv resolves staging, production, and development cleanly", () => {
  withEnv({ CORTEXGATE_ENV: "staging" }, () => {
    assert.equal(getRuntimeEnv(), "staging");
    assert.equal(isRequireDatabaseEnabled(), true);
  });
  withEnv({ CORTEXGATE_ENV: "stg" }, () => {
    assert.equal(getRuntimeEnv(), "staging");
  });
  withEnv({ CORTEXGATE_ENV: "production" }, () => {
    assert.equal(getRuntimeEnv(), "production");
  });
  withEnv({ CORTEXGATE_ENV: undefined, NODE_ENV: "test" }, () => {
    assert.equal(getRuntimeEnv(), "development");
  });
});

test("assertDatabaseMatchesEnv blocks cross-environment database URLs", () => {
  assert.equal(
    assertDatabaseMatchesEnv("postgresql://cg@127.0.0.1:5433/cortexgate_prod", "staging").ok,
    false,
  );
  assert.equal(
    assertDatabaseMatchesEnv("postgresql://cg@db.production.internal:5432/app", "staging").ok,
    false,
  );
  assert.equal(
    assertDatabaseMatchesEnv("postgresql://cg@127.0.0.1:5433/cortexgate_staging", "production").ok,
    false,
  );
  assert.equal(
    assertDatabaseMatchesEnv("postgresql://cg@127.0.0.1:5433/cortexgate", "staging", {
      requireStagingMarker: true,
    }).ok,
    false,
  );
  const okVerdict = assertDatabaseMatchesEnv(
    "postgresql://cg:secretpass@127.0.0.1:5433/cortexgate_staging",
    "staging",
    { requireStagingMarker: true },
  );
  assert.equal(okVerdict.ok, true);
  assert.equal(okVerdict.maskedTarget, "127.0.0.1:5433/cortexgate_staging");
});

test("staging upstream policy blocks live vendors in simulated and allowlist modes", () => {
  withEnv(
    {
      CORTEXGATE_ENV: "staging",
      CORTEXGATE_STAGING_UPSTREAM_MODE: undefined,
      CORTEXGATE_STAGING_UPSTREAM_ALLOWLIST: undefined,
    },
    () => {
      assert.equal(getStagingUpstreamMode(), "simulated");
      assert.equal(isUpstreamHostAllowedInStaging("https://api.openai.com/v1").allowed, false);
      assert.equal(isUpstreamHostAllowedInStaging("http://127.0.0.1:9999").allowed, false);
    },
  );

  withEnv(
    {
      CORTEXGATE_ENV: "staging",
      CORTEXGATE_STAGING_UPSTREAM_MODE: "allowlist",
      CORTEXGATE_STAGING_UPSTREAM_ALLOWLIST: "mock.staging.local,*.sandbox.internal",
    },
    () => {
      assert.equal(getStagingUpstreamMode(), "allowlist");
      assert.equal(isUpstreamHostAllowedInStaging("http://127.0.0.1:4010/v1").allowed, true);
      assert.equal(isUpstreamHostAllowedInStaging("https://mock.staging.local/v1").allowed, true);
      assert.equal(isUpstreamHostAllowedInStaging("https://llm.sandbox.internal/v1").allowed, true);
      assert.equal(isUpstreamHostAllowedInStaging("https://api.openai.com/v1").allowed, false);
      assert.equal(isUpstreamHostAllowedInStaging("https://api.anthropic.com/v1").allowed, false);
    },
  );

  withEnv(
    {
      CORTEXGATE_ENV: "staging",
      CORTEXGATE_STAGING_UPSTREAM_MODE: "live",
    },
    () => {
      assert.equal(isUpstreamHostAllowedInStaging("https://api.openai.com/v1").allowed, true);
    },
  );
});

test("API keys and financial limits isolate staging from production", async () => {
  await withEnv(
    {
      CORTEXGATE_ENV: "staging",
      CORTEXGATE_STAGING_MAX_DEPOSIT_USD: undefined,
      CORTEXGATE_STAGING_MAX_ADMIN_ADJUST_USD: undefined,
    },
    async () => {
      assert.equal(getStagingApiKeyPrefix(), "sk-cg-stg-");
      const generated = newKeySecret();
      assert.ok(generated.startsWith("sk-cg-stg-"));
      assert.equal(getStagingMaxDepositUsd(), 500);
      assert.equal(getStagingMaxAdminAdjustUsd(), 1_000);
      assert.equal(isKeyRejectedByEnvironment("sk-cg-live-secret").rejected, true);
      assert.equal(isKeyRejectedByEnvironment(generated).rejected, false);
    },
  );

  await withEnv({ CORTEXGATE_ENV: "production" }, async () => {
    assert.equal(getStagingApiKeyPrefix(), "sk-cg-");
    assert.equal(isKeyRejectedByEnvironment("sk-cg-stg-demo-123").rejected, true);
    assert.equal(await verifyKey("sk-cg-stg-demo-123"), null);
  });
});

test("staging secret hygiene rejects weak or duplicated secrets", () => {
  withEnv(
    {
      CORTEXGATE_SESSION_SECRET: "local-dev-session-secret",
      CORTEXGATE_SECRET: undefined,
    },
    () => {
      const check = checkStagingSecretHygiene();
      assert.equal(check.ok, false);
      assert.ok(check.issues.length >= 2);
    },
  );

  withEnv(
    {
      CORTEXGATE_SESSION_SECRET: "staging-session-secret-0123456789abcdef",
      CORTEXGATE_SECRET: "staging-sealing-secret-fedcba9876543210",
    },
    () => {
      const check = checkStagingSecretHygiene();
      assert.equal(check.ok, true);
      assert.equal(check.issues.length, 0);
    },
  );
});

test("staging Basic Auth gate, X-Robots-Tag, and robots.txt enforce isolation", () => {
  withEnv(
    {
      CORTEXGATE_ENV: "staging",
      CORTEXGATE_STAGING_BASIC_AUTH: "qa-team:strong-pass-123",
      CORTEXGATE_SESSION_SECRET: "staging-session-secret-0123456789abcdef",
    },
    () => {
      const deniedBasic = proxy(new NextRequest("http://localhost:3100/"));
      assert.equal(deniedBasic.status, 401);
      assert.equal(deniedBasic.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
      assert.equal(deniedBasic.headers.get("x-cortexgate-env"), "staging");

      const badCreds = verifyStagingBasicAuthHeader("Basic " + Buffer.from("qa-team:wrong").toString("base64"));
      assert.equal(badCreds.authorized, false);

      const authHeader = "Basic " + Buffer.from("qa-team:strong-pass-123").toString("base64");
      const allowedPublic = proxy(
        new NextRequest("http://localhost:3100/", { headers: { authorization: authHeader } }),
      );
      assert.equal(allowedPublic.status, 200);
      assert.equal(allowedPublic.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

      const token = signSession({ userId: "u1", email: "demo@staging.cortexgate.local", role: "user" });
      const allowedConsole = proxy(
        new NextRequest("http://localhost:3100/dashboard", {
          headers: {
            authorization: authHeader,
            cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
          },
        }),
      );
      assert.equal(allowedConsole.status, 200);
      assert.equal(allowedConsole.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

      const stgRobots = callRobots();
      assert.deepEqual(stgRobots, { rules: { userAgent: "*", disallow: "/" } });
    },
  );

  withEnv({ CORTEXGATE_ENV: "production" }, () => {
    const prodRobots = callRobots();
    assert.deepEqual(prodRobots.rules, { userAgent: "*", allow: "/" });
    assert.ok(prodRobots.sitemap);
  });
});

test("health route fails closed in staging when DATABASE_URL is missing and reports guardrails", async () => {
  await withEnv(
    {
      CORTEXGATE_ENV: "staging",
      DATABASE_URL: undefined,
      REQUIRE_DATABASE: undefined,
      CORTEXGATE_SESSION_SECRET: "staging-session-secret-0123456789abcdef",
      CORTEXGATE_SECRET: "staging-sealing-secret-fedcba9876543210",
    },
    async () => {
      const response = await healthGet();
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("x-cortexgate-env"), "staging");
      const body = (await response.json()) as {
        status: string;
        environment: string;
        upstreamMode: string;
        guardrails: Array<{ id: string }>;
      };
      assert.equal(body.status, "degraded");
      assert.equal(body.environment, "staging");
      assert.equal(body.upstreamMode, "simulated");
      assert.ok(evaluateEnvironmentGuardrails("staging").some((g) => g.id === "db_isolation" && g.status === "block"));
    },
  );
});
