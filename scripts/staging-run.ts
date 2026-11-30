import { execFileSync, spawn } from "node:child_process";
import path from "node:path";

const mode = process.argv[2] ?? "start";
if (mode !== "build" && mode !== "start" && mode !== "dev") {
  console.error("Usage: tsx scripts/staging-run.ts <build|start|dev>");
  process.exit(1);
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  CORTEXGATE_ENV: "staging",
  CORTEXGATE_STAGING_STRICT_DB: process.env.CORTEXGATE_STAGING_STRICT_DB ?? "true",
  REQUIRE_DATABASE: process.env.REQUIRE_DATABASE ?? "true",
};

execFileSync(
  process.execPath,
  ["--import", "tsx", "scripts/staging-check.ts"],
  { stdio: "inherit", env },
);

const nextBin = path.resolve(process.cwd(), "node_modules", ".bin", "next");
const port = process.env.PORT ?? "3100";
const nextArgs =
  mode === "build"
    ? ["build"]
    : mode === "dev"
      ? ["dev", "-p", port]
      : ["start", "-p", port];

const child = spawn(nextBin, nextArgs, {
  stdio: "inherit",
  env,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
