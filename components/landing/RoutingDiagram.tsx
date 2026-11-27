"use client";

import { useState } from "react";
import type { Combo, Model } from "@/lib/data";
import { classNames, ms } from "@/lib/format";

type Mode = "healthy" | "429" | "latency";

interface NodeState {
  label: string;
  tone: "active" | "warm" | "idle" | "alert";
}

function stateFor(index: number, mode: Mode): NodeState {
  if (mode === "healthy") {
    if (index === 0) return { label: "ACTIVE", tone: "active" };
    if (index === 1) return { label: "WARM", tone: "warm" };
    return { label: "READY", tone: "idle" };
  }
  if (mode === "429") {
    if (index === 0) return { label: "429 RATE LIMIT", tone: "alert" };
    if (index === 1) return { label: "ACTIVE", tone: "active" };
    return { label: "READY", tone: "idle" };
  }
  if (index === 0) return { label: "SLOW 1,200MS", tone: "alert" };
  if (index === 1) return { label: "HEDGED", tone: "active" };
  return { label: "READY", tone: "idle" };
}

const NODE_Y = [8, 100, 192];
const NODE_H = 50;
const NODE_CENTER = NODE_Y.map((y) => y + NODE_H / 2);

export default function RoutingDiagram({
  combos,
  modelById,
  edgeBadge,
}: {
  combos: Combo[];
  modelById: Record<string, Model>;
  edgeBadge: { pop: string; ms: number };
}) {
  const [mode, setMode] = useState<Mode>("healthy");
  const combo = combos[0];
  const steps = (combo?.steps ?? []).flatMap((step) => {
    const model = modelById[step.modelId];
    return model ? [{ role: step.role, trigger: step.trigger, model }] : [];
  });
  const telemetry: Record<Mode, { status: string; switchMs: number }> = {
    healthy: { status: "HEALTHY", switchMs: edgeBadge.ms },
    "429": { status: "FAILOVER", switchMs: edgeBadge.ms },
    latency: { status: "HEDGED", switchMs: steps[0]?.model.ttftMs ?? 0 },
  };
  const current = telemetry[mode];
  const states = steps.map((_, index) => stateFor(index, mode));

  return (
    <article className="card lp-card lp-span-7" aria-labelledby="route-card-title">
      <div className="lp-card-head">
        <div>
          <span className="lp-card-kicker">01 / Server-side combos</span>
          <h3 className="lp-card-title" id="route-card-title">
            Cache-sticky combos and automatic failover
          </h3>
        </div>
        <div className="lp-card-actions">
          <button
            type="button"
            className="lp-mini-btn"
            aria-pressed={mode === "429"}
            onClick={() => setMode(mode === "429" ? "healthy" : "429")}
          >
            Simulate 429
          </button>
          <button
            type="button"
            className="lp-mini-btn"
            aria-pressed={mode === "latency"}
            onClick={() => setMode(mode === "latency" ? "healthy" : "latency")}
          >
            Latency spike
          </button>
        </div>
      </div>

      <svg
        className="lp-route-svg"
        viewBox="0 0 620 250"
        role="img"
        aria-label={`Routing diagram. Your app reaches the CortexGate edge, then ${combo?.slug ?? ""} dispatches to ${steps
          .map((step) => `${step.model.name} as ${step.role.toLowerCase()} in state ${stateFor(steps.indexOf(step), mode).label.toLowerCase()}`)
          .join(", ")}. Edge status ${current.status.toLowerCase()}.`}
      >
        <g>
          <rect className="lp-box" x="8" y="100" width="110" height="50" rx="8" />
          <text className="lp-t-name" x="63" y="122" textAnchor="middle">
            Your app
          </text>
          <text className="lp-t-sub" x="63" y="137" textAnchor="middle">
            SDK or HTTP
          </text>
        </g>

        <g>
          <rect className="lp-box lp-box-edge" x="158" y="100" width="150" height="50" rx="8" />
          <text className="lp-t-name" x="233" y="122" textAnchor="middle">
            CortexGate edge
          </text>
          <text className="lp-t-sub" x="233" y="137" textAnchor="middle">
            {ms(edgeBadge.ms)} overhead
          </text>
        </g>

        <path
          className="lp-path"
          data-active="true"
          d="M118 125 C 138 125, 138 125, 158 125"
        />
        {steps.map((step, index) => (
          <path
            key={`path-${step.model.id}`}
            className="lp-path"
            data-active={states[index].tone === "active" || undefined}
            d={`M308 125 C 344 125, 344 ${NODE_CENTER[index]}, 380 ${NODE_CENTER[index]}`}
          />
        ))}

        {steps.map((step, index) => {
          const state = states[index];
          return (
            <g key={step.model.id}>
              <rect
                className="lp-box"
                data-tone={state.tone}
                x="380"
                y={NODE_Y[index]}
                width="232"
                height={NODE_H}
                rx="8"
              />
              <text className="lp-t-name" x="396" y={NODE_Y[index] + 21}>
                {step.model.name}
              </text>
              <text className="lp-t-sub" x="396" y={NODE_Y[index] + 37}>
                {step.role} · {state.label}
              </text>
            </g>
          );
        })}
      </svg>

      <ol className="lp-route-stack">
        <li className="lp-route-stack-item">
          <span className="lp-route-stack-name">Your app</span>
          <span className="lp-route-stack-meta">SDK or HTTP</span>
        </li>
        <li className="lp-route-stack-item">
          <span className="lp-route-stack-name">CortexGate edge</span>
          <span className="lp-route-stack-meta">{ms(edgeBadge.ms)} overhead</span>
        </li>
        {steps.map((step, index) => (
          <li className="lp-route-stack-item" key={`stack-${step.model.id}`}>
            <span className="lp-route-stack-name">{step.model.name}</span>
            <span className="lp-route-stack-meta">
              {step.role} · {states[index].label}
            </span>
          </li>
        ))}
      </ol>

      <div className="lp-telemetry" role="status" aria-live="polite">
        <span className={classNames("lp-telemetry-status", mode !== "healthy" && "is-alert")}>
          STATUS {current.status}
        </span>
        <span>SWITCH TIME {ms(current.switchMs)}</span>
        <span>DROPPED 0</span>
        <span>CACHE {combo?.cacheHitPct ?? 0}% HIT</span>
      </div>
    </article>
  );
}
