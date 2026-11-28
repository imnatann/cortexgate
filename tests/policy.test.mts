import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_POLICY,
  hedgeError,
  policyFromCombo,
  policyFromForm,
  priceError,
} from "../lib/combos/policy.ts";
import { COMBOS } from "../lib/data.ts";

test("priceError rejects a ceiling below the floor and accepts the default", () => {
  assert.equal(
    priceError("0"),
    "Enter a ceiling between $0.01 and $5.00 per 1M input tokens.",
  );
  assert.equal(priceError("1.00"), null);
  assert.equal(priceError("2.5"), null);
  assert.equal(priceError("5.01"), "Enter a ceiling between $0.01 and $5.00 per 1M input tokens.");
  assert.equal(priceError("1.234"), "Use digits with up to two decimals, for example 1.00.");
});

test("hedgeError enforces the 100-5000ms window", () => {
  assert.equal(hedgeError("99"), "Enter a threshold between 100 and 5000 ms.");
  assert.equal(hedgeError("900"), null);
  assert.equal(hedgeError("5001"), "Enter a threshold between 100 and 5000 ms.");
  assert.equal(hedgeError("9.5"), "Use whole milliseconds, for example 900.");
});

test("policyFromForm converts the hidden fields to columns", () => {
  const formData = new FormData();
  formData.set("policyStickyCache", "on");
  formData.set("policyReasoning", "low");
  formData.set("policyPriceCeiling", "2.50");
  formData.set("policyHedgeMs", "1200");

  assert.deepEqual(policyFromForm(formData), {
    stickyCache: true,
    reasoning: "low",
    priceCeilingMicros: 2_500_000,
    hedgeMs: 1200,
  });
});

test("policyFromForm reports the first invalid field", () => {
  const formData = new FormData();
  formData.set("policyReasoning", "extreme");
  formData.set("policyPriceCeiling", "2.50");
  formData.set("policyHedgeMs", "1200");
  assert.deepEqual(policyFromForm(formData), {
    error: "Reasoning clamp must be off, low, medium or high.",
  });

  const badCeiling = new FormData();
  badCeiling.set("policyReasoning", "medium");
  badCeiling.set("policyPriceCeiling", "0");
  badCeiling.set("policyHedgeMs", "900");
  assert.deepEqual(policyFromForm(badCeiling), {
    error: "Enter a ceiling between $0.01 and $5.00 per 1M input tokens.",
  });

  const badHedge = new FormData();
  badHedge.set("policyReasoning", "medium");
  badHedge.set("policyPriceCeiling", "1.00");
  badHedge.set("policyHedgeMs", "99");
  assert.deepEqual(policyFromForm(badHedge), {
    error: "Enter a threshold between 100 and 5000 ms.",
  });
});

test("policyFromCombo renders the columns as editable strings", () => {
  const combo = COMBOS[0];
  assert.ok(combo);
  assert.deepEqual(policyFromCombo(combo), DEFAULT_POLICY);
  assert.deepEqual(
    policyFromCombo({ ...combo, stickyCache: false, reasoning: "high", priceCeilingMicros: 250_000, hedgeMs: 1200 }),
    { stickyCache: false, reasoning: "high", priceCeiling: "0.25", hedgeMs: "1200" },
  );
});
