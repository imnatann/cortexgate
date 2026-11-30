"use client";

import Link from "next/link";
import { useEnvironment } from "@/components/ui/EnvironmentContext";
import type { UserRole } from "@/lib/data";
import { classNames } from "@/lib/format";
import s from "./StagingBanner.module.css";

interface StagingBannerProps {
  variant?: "console" | "public";
  role?: UserRole;
}

export function StagingBanner({ variant = "console", role }: StagingBannerProps) {
  const env = useEnvironment();
  if (!env.isStaging) return null;

  const upstreamLabel =
    env.upstreamMode === "simulated"
      ? "UPSTREAM: SIMULATED ($0 SPEND)"
      : env.upstreamMode === "allowlist"
        ? "UPSTREAM: ALLOWLIST ONLY"
        : "UPSTREAM: LIVE OPT-IN";

  const targetHref = variant === "console" && role === "admin" ? "/admin" : "/status";
  const targetLabel =
    variant === "console" && role === "admin" ? "Inspect guardrails" : "Environment status";

  return (
    <div className={s.bar} role="region" aria-label="Staging environment guardrails">
      <div className={classNames(s.inner, variant === "public" && s.innerPublic)}>
        <div className={s.left}>
          <span className={s.tag}>
            <span className={s.dot} aria-hidden="true" />
            STAGING MODE
          </span>
          <div className={s.rules}>
            <span className={s.ruleItem}>{upstreamLabel}</span>
            <span className={s.ruleItem}>KEYS: {env.keyPrefix}*</span>
            <span className={s.ruleItem}>CAP: ${env.maxDepositUsd}/TX</span>
            {env.maskedDbTarget ? (
              <span className={classNames(s.ruleItem, s.ruleItemDb)}>
                DB: {env.maskedDbTarget}
              </span>
            ) : null}
            <span className={classNames(s.ruleItem, s.ruleItemNoIndex)}>NOINDEX</span>
          </div>
        </div>
        <div className={s.actions}>
          <Link href={targetHref} className={s.link}>
            {targetLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
