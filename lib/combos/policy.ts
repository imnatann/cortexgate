import type { Combo, ReasoningEffort } from "@/lib/data";

/** The studio's editable form of the policy columns; both the grid and the save action read it. */
export interface PolicyState {
  stickyCache: boolean;
  reasoning: ReasoningEffort;
  priceCeiling: string;
  hedgeMs: string;
}

export const DEFAULT_POLICY: PolicyState = {
  stickyCache: true,
  reasoning: "medium",
  priceCeiling: "1.00",
  hedgeMs: "900",
};

export function priceError(value: string): string | null {
  const clean = value.trim();
  if (!clean) return "Enter a ceiling between $0.01 and $5.00 per 1M input tokens.";
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) {
    return "Use digits with up to two decimals, for example 1.00.";
  }
  const amount = Number(clean);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > 5) {
    return "Enter a ceiling between $0.01 and $5.00 per 1M input tokens.";
  }
  return null;
}

export function hedgeError(value: string): string | null {
  const clean = value.trim();
  if (!clean) return "Enter a threshold between 100 and 5000 ms.";
  if (!/^\d+$/.test(clean)) return "Use whole milliseconds, for example 900.";
  const amount = Number(clean);
  if (!Number.isFinite(amount) || amount < 100 || amount > 5000) {
    return "Enter a threshold between 100 and 5000 ms.";
  }
  return null;
}

/** The stored columns as the studio's editable strings. */
export function policyFromCombo(combo: Combo): PolicyState {
  return {
    stickyCache: combo.stickyCache,
    reasoning: combo.reasoning,
    priceCeiling: (combo.priceCeilingMicros / 1_000_000).toFixed(2),
    hedgeMs: String(combo.hedgeMs),
  };
}

/** Form fields to columns, or the first validation message. */
export function policyFromForm(
  formData: FormData,
):
  | { stickyCache: boolean; reasoning: ReasoningEffort; priceCeilingMicros: number; hedgeMs: number }
  | { error: string } {
  const reasoning = String(formData.get("policyReasoning") ?? "");
  if (reasoning !== "off" && reasoning !== "low" && reasoning !== "medium" && reasoning !== "high") {
    return { error: "Reasoning clamp must be off, low, medium or high." };
  }
  const ceiling = String(formData.get("policyPriceCeiling") ?? "");
  const ceilingIssue = priceError(ceiling);
  if (ceilingIssue) return { error: ceilingIssue };
  const hedge = String(formData.get("policyHedgeMs") ?? "");
  const hedgeIssue = hedgeError(hedge);
  if (hedgeIssue) return { error: hedgeIssue };

  return {
    stickyCache: formData.get("policyStickyCache") === "on",
    reasoning,
    priceCeilingMicros: Math.round(Number(ceiling.trim()) * 1_000_000),
    hedgeMs: Number(hedge.trim()),
  };
}
