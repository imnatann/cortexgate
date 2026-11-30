import {
  assertDatabaseMatchesEnv,
  evaluateEnvironmentGuardrails,
  getRuntimeEnv,
} from "../lib/env";

function main(): void {
  const args = new Set(process.argv.slice(2));
  const strict = args.has("--strict");
  const env = getRuntimeEnv();

  console.log(`CortexGate Staging Preflight Check (env=${env}, strict=${strict})`);
  console.log("=".repeat(72));

  if (env !== "staging") {
    console.error(
      `[BLOCK] CORTEXGATE_ENV resolved to "${env}", expected "staging". Set CORTEXGATE_ENV=staging.`,
    );
    process.exitCode = 1;
    return;
  }

  const dbUrl = (process.env.DATABASE_URL ?? "").trim();
  if (!dbUrl) {
    console.error("[BLOCK] DATABASE_URL is required in staging mode.");
    process.exitCode = 1;
    return;
  }

  const strictDbVerdict = assertDatabaseMatchesEnv(dbUrl, "staging", {
    requireStagingMarker: true,
  });
  if (!strictDbVerdict.ok) {
    console.error(`[BLOCK] ${strictDbVerdict.reason}`);
    process.exitCode = 1;
    return;
  }

  const checks = evaluateEnvironmentGuardrails("staging");
  let blocked = 0;
  let warned = 0;

  for (const check of checks) {
    const badge =
      check.status === "pass" ? "PASS " : check.status === "warn" ? "WARN " : "BLOCK";
    console.log(`[${badge}] ${check.label}: ${check.summary}`);
    if (check.status !== "pass") {
      console.log(`        Rule: ${check.rule}`);
    }
    if (check.status === "block") blocked += 1;
    if (check.status === "warn") warned += 1;
  }

  console.log("=".repeat(72));
  console.log(`Summary: ${checks.length - blocked - warned} pass, ${warned} warn, ${blocked} block`);

  if (blocked > 0 || (strict && warned > 0)) {
    console.error(
      blocked > 0
        ? "Staging preflight failed due to blocked guardrails."
        : "Staging preflight failed in --strict mode due to guardrail warnings.",
    );
    process.exitCode = 1;
  }
}

main();
