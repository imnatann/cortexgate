"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PublicEnvSummary } from "@/lib/env";

const DEFAULT_ENV_SUMMARY: PublicEnvSummary = {
  env: "production",
  isStaging: false,
  isProduction: true,
  upstreamMode: "live",
  upstreamAllowlist: [],
  keyPrefix: "sk-cg-",
  maxDepositUsd: 10_000,
  maxAdminAdjustUsd: 10_000,
  maskedDbTarget: null,
  noIndex: false,
  basicAuthEnabled: false,
  requireDatabase: false,
  guardrails: [],
};

const EnvironmentContext = createContext<PublicEnvSummary>(DEFAULT_ENV_SUMMARY);

export function EnvironmentProvider({
  value,
  children,
}: {
  value: PublicEnvSummary;
  children: ReactNode;
}) {
  return <EnvironmentContext.Provider value={value}>{children}</EnvironmentContext.Provider>;
}

export function useEnvironment(): PublicEnvSummary {
  return useContext(EnvironmentContext);
}
