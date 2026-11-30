"use client";

import { useEffect, useMemo, useState } from "react";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import CopyButton from "@/components/ui/CopyButton";
import SelectMenu from "@/components/ui/SelectMenu";
import { playgroundPresets, type Combo, type Model } from "@/lib/data";
import { classNames, ms, pct, usd } from "@/lib/format";
import { group } from "./format";

type ViewId = "single" | "split" | "raw";

const VIEWS = [
  { id: "single", label: "Single routed" },
  { id: "split", label: "Side-by-side" },
  { id: "raw", label: "Raw JSON" },
];

export default function PlaygroundConsole({
  combos,
  models,
  edgeBadge,
}: {
  combos: Combo[];
  models: Model[];
  edgeBadge: { pop: string; ms: number };
}) {
  const modelById = useMemo(
    () => Object.fromEntries(models.map((model) => [model.id, model])),
    [models],
  );
  const [view, setView] = useState<ViewId>("single");
  const [presetId, setPresetId] = useState(playgroundPresets[0].id);
  const [routeId, setRouteId] = useState(combos[0]?.slug ?? "");
  const [prompt, setPrompt] = useState(playgroundPresets[0].prompt);
  const [cache, setCache] = useState(true);
  const [progress, setProgress] = useState(0);
  const [streaming, setStreaming] = useState(false);
  const [ran, setRan] = useState(false);

  const preset = useMemo(
    () => playgroundPresets.find((item) => item.id === presetId) ?? playgroundPresets[0],
    [presetId],
  );

  const combo = combos.find((item) => item.slug === routeId);
  const primary = combo ? modelById[combo.steps[0]?.modelId] : modelById[routeId];
  const primaryResponse = preset.responses[0];
  const secondResponse = preset.responses[1] ?? preset.responses[0];
  const body = primaryResponse.body;

  const cost = useMemo(() => {
    const inputRate = primary?.poolIn ?? 0;
    const outputRate = primary?.poolOut ?? 0;
    const cachedShare = cache ? 0.1 : 1;
    return (
      (preset.metrics.tokensIn * inputRate * cachedShare + preset.metrics.tokensOut * outputRate) /
      1_000_000
    );
  }, [cache, preset.metrics.tokensIn, preset.metrics.tokensOut, primary?.poolIn, primary?.poolOut]);

  const ttft = combo ? combo.avgTtftMs : (primary?.ttftMs ?? 0);
  const discount = combo ? combo.avgDiscountPct : (primary?.discount ?? 0);

  useEffect(() => {
    if (!streaming) return;
    const timer = window.setInterval(() => {
      setProgress((current) => Math.min(body.length, current + 6));
    }, 24);
    return () => window.clearInterval(timer);
  }, [streaming, body]);

  useEffect(() => {
    if (streaming && progress >= body.length) setStreaming(false);
  }, [streaming, progress, body.length]);

  function selectPreset(id: string) {
    const next = playgroundPresets.find((item) => item.id === id);
    if (!next) return;
    setPresetId(next.id);
    setPrompt(next.prompt);
    setProgress(0);
    setStreaming(false);
    setRan(false);
  }

  function selectRoute(id: string) {
    setRouteId(id);
    setProgress(0);
    setStreaming(false);
    setRan(false);
  }

  function run() {
    setProgress(0);
    setRan(true);
    setStreaming(true);
  }

  function stop() {
    setStreaming(false);
  }

  const rawPayload = {
    route: routeId,
    route_type: combo ? "combo" : "direct",
    model: primary?.name ?? routeId,
    request: {
      model: routeId,
      stream: true,
      messages: [
        { role: "system", content: preset.systemPrompt },
        { role: "user", content: prompt },
      ],
    },
    metrics: {
      ttft_ms: ttft,
      output_tps: primary?.speed ?? 0,
      tokens_in: preset.metrics.tokensIn,
      tokens_out: preset.metrics.tokensOut,
      cost_usd: Number(cost.toFixed(6)),
      cache,
      discount_pct: discount,
    },
    response: {
      model: primaryResponse.label,
      language: primaryResponse.language,
      body: ran ? body.slice(0, progress) : null,
    },
  };

  const cursor = streaming ? <span className="lp-cursor" aria-hidden="true" /> : null;

  function outputPane(
    label: string,
    language: string,
    text: string,
    showCursor: boolean,
  ) {
    return (
      <div className="lp-terminal-pane">
        <div className="lp-terminal-head">
          <span className="lp-terminal-source">
            <span className="lp-terminal-model">{label}</span>
            <span className="badge">{language}</span>
          </span>
        </div>
        <pre className="lp-terminal-body" tabIndex={0}>
          {text}
          {showCursor ? cursor : null}
        </pre>
      </div>
    );
  }

  return (
    <section className="section" id="playground" aria-labelledby="playground-title">
      <div className="container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Interactive gateway console</span>
            <h2 className="h2" id="playground-title">
              Test smart routing and compare frontier models in real time.
            </h2>
          </div>
          <Tabs
            items={VIEWS}
            value={view}
            onChange={(id) => setView(id as ViewId)}
            ariaLabel="Playground output view"
          />
        </div>

        <div className="card lp-console">
          <div className="lp-console-bar">
            <div className="lp-select">
              <span className="lp-select-label">Route</span>
              <SelectMenu
                ariaLabel="Playground route"
                size="sm"
                minMenuWidth={280}
                className="lp-select-input"
                value={routeId}
                onChange={selectRoute}
                options={[
                  ...combos.map((item) => ({
                    value: item.slug,
                    label: item.slug,
                    hint: `${item.name} · ${item.steps.length} steps`,
                    badge: `-${Math.round(item.avgDiscountPct)}%`,
                  })),
                  ...models.map((model) => ({
                    value: model.id,
                    label: model.name,
                    hint: model.id,
                    badge: `${usd(model.poolIn, 2)}/1M`,
                    provider: model.provider,
                  })),
                ]}
              />
            </div>

            <div className="lp-console-bar-right">
              <span className="badge">Stream preview</span>
              <CopyButton value={body} label="Copy output" variant="ghost" />
            </div>
          </div>

          <div className="lp-console-body">
            <div className="lp-console-controls">
              <div className="lp-chips" role="group" aria-label="Prompt presets">
                {playgroundPresets.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="lp-chip"
                    aria-pressed={item.id === presetId}
                    onClick={() => selectPreset(item.id)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
              <Toggle
                checked={cache}
                onChange={setCache}
                label="Semantic cache"
                description="Serve repeated input from sticky cache at 10 percent of the pool input rate."
              />
            </div>

            <div className="lp-prompt">
              <label className="lp-prompt-label" htmlFor="console-prompt">
                Prompt
              </label>
              <textarea
                id="console-prompt"
                className="input lp-prompt-input"
                value={prompt}
                rows={3}
                onChange={(event) => setPrompt(event.target.value)}
              />
              <div className="lp-prompt-actions">
                <button
                  type="button"
                  className="btn btn-solid"
                  onClick={run}
                  disabled={streaming}
                >
                  {ran ? "Run again" : "Run completion"}
                  <span className="lp-key" aria-hidden="true">
                    ↵
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={stop}
                  disabled={!streaming}
                >
                  Stop
                </button>
                <span className="lp-prompt-note mono">
                  {group(preset.metrics.tokensIn)} in / {group(preset.metrics.tokensOut)} out
                  tokens
                </span>
              </div>
            </div>

            <div
              role="tabpanel"
              id="panel-single"
              aria-labelledby="tab-single"
              hidden={view !== "single"}
            >
              <div className="lp-terminal">
                <div className="lp-terminal-head">
                  <span className="lp-terminal-source">
                    <span
                      className="status-dot"
                      data-streaming={streaming || undefined}
                      aria-hidden="true"
                    />
                    <span className="lp-terminal-model">{primaryResponse.label}</span>
                    <span className="badge">{routeId}</span>
                  </span>
                  <span className="lp-terminal-metrics">
                    <span>TTFT {ms(ttft)}</span>
                    <span>{primary?.speed ?? 0} tok/s</span>
                    <span>{usd(cost, 4)}</span>
                    <span>-{pct(discount)} vs list</span>
                  </span>
                </div>
                {ran ? (
                  <pre className="lp-terminal-body" tabIndex={0}>
                    {body.slice(0, progress)}
                    {cursor}
                  </pre>
                ) : (
                  <p className="lp-terminal-empty">
                    Run the completion to stream the preset response through the selected route.
                  </p>
                )}
                <div className="lp-console-footer">
                  <span>EDGE POP {edgeBadge.pop} ({ms(edgeBadge.ms)} overhead)</span>
                  <span>BILLING USDC PER TOKEN</span>
                  <span>CACHE {cache ? "STICKY PROMPT CACHE ACTIVE" : "DISABLED"}</span>
                </div>
              </div>
            </div>

            <div
              role="tabpanel"
              id="panel-split"
              aria-labelledby="tab-split"
              hidden={view !== "split"}
            >
              <div className="lp-terminal lp-terminal-split">
                {ran ? (
                  <>
                    {outputPane(
                      primaryResponse.label,
                      primaryResponse.language,
                      primaryResponse.body.slice(0, progress),
                      streaming,
                    )}
                    {outputPane(
                      secondResponse.label,
                      secondResponse.language,
                      secondResponse.body.slice(0, progress),
                      streaming,
                    )}
                  </>
                ) : (
                  <p className="lp-terminal-empty lp-terminal-empty-wide">
                    Run the completion to compare two models on the same prompt. The left pane is
                    the route primary, the right pane is the preset alternate.
                  </p>
                )}
              </div>
            </div>

            <div
              role="tabpanel"
              id="panel-raw"
              aria-labelledby="tab-raw"
              hidden={view !== "raw"}
            >
              <div className="lp-terminal">
                <div className="lp-terminal-head">
                  <span className="lp-terminal-source">
                    <span className="lp-terminal-model">Request envelope</span>
                    <span className="badge">{routeId}</span>
                  </span>
                  <span className="lp-terminal-metrics">
                    <span>{group(preset.metrics.tokensIn)} in</span>
                    <span>{group(preset.metrics.tokensOut)} out</span>
                    <span>{usd(cost, 4)}</span>
                  </span>
                </div>
                <pre className={classNames("lp-terminal-body", "lp-json")} tabIndex={0}>
                  {view === "raw" ? JSON.stringify(rawPayload, null, 2) : null}
                </pre>
                <div className="lp-console-footer">
                  <span>SCHEMA RESPONSES COMPATIBLE</span>
                  <span>STREAM SSE</span>
                  <span>TRACE {preset.id}</span>
                </div>
              </div>
            </div>

            <p className="lp-console-note">
              Sample output is fixed per preset. Latency, speed and discount follow the selected
              route; cost also follows the cache switch.
            </p>
            <span className="cg-visually-hidden" role="status">
              {streaming ? "Streaming response" : ran ? "Response complete" : ""}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
