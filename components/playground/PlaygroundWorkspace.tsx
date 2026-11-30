"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Tabs from "@/components/ui/Tabs";
import SelectMenu from "@/components/ui/SelectMenu";
import ArenaPane, {
  type ArenaStatus,
  type HeaderRow,
  type PaneOption,
  type TraceRow,
} from "@/components/playground/ArenaPane";
import SettingsRail, {
  type GuardrailKey,
  type GuardrailState,
} from "@/components/playground/SettingsRail";
import { playgroundPresets, type Combo, type Model } from "@/lib/data";
import { classNames, ms, pct, usd } from "@/lib/format";
import styles from "@/app/playground/playground.module.css";

type Mode = "single" | "split" | "combo";
type PaneKey = "a" | "b";

interface PaneRuntime {
  text: string;
  status: ArenaStatus;
  language: string;
}

interface RunLedger {
  tokensIn: number;
  tokensOut: number;
  cost: number;
  saved: number;
}

interface StreamSpec {
  key: PaneKey;
  target: string;
  language: string;
  cps: number;
  startedAt: number;
  ledger: RunLedger;
}

interface SessionTotals {
  tokensIn: number;
  tokensOut: number;
  burn: number;
  saved: number;
}

interface Route {
  combo: Combo | undefined;
  model: Model | undefined;
}

const IDLE_PANE: PaneRuntime = { text: "", status: "idle", language: "md" };
const CHARS_PER_SECOND = 340;

const STRATEGY_LABEL: Record<string, string> = {
  "lowest-rate": "Lowest pool rate",
  "lowest-ttft": "Lowest TTFT",
  "sticky-cache": "Sticky cache priority",
};

function maskPii(value: string): { text: string; count: number } {
  let count = 0;
  const text = value
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, () => {
      count += 1;
      return "[email]";
    })
    .replace(/\b\d{3}[- ]?\d{3}[- ]?\d{4}\b/g, () => {
      count += 1;
      return "[phone]";
    });
  return { text, count };
}

export default function PlaygroundWorkspace({
  combos,
  models,
}: {
  combos: Combo[];
  models: Model[];
}) {
  const modelById = useMemo<Record<string, Model>>(
    () => Object.fromEntries(models.map((model) => [model.id, model])),
    [models],
  );
  const [mode, setMode] = useState<Mode>("split");
  const [presetId, setPresetId] = useState(playgroundPresets[0].id);
  const [systemPrompt, setSystemPrompt] = useState(playgroundPresets[0].systemPrompt);
  const [prompt, setPrompt] = useState(playgroundPresets[0].prompt);
  const [strategy, setStrategy] = useState("lowest-rate");
  const [temperature, setTemperature] = useState(0.2);
  const [maxTokens, setMaxTokens] = useState(4096);
  const [topP, setTopP] = useState(0.95);
  const [guardrails, setGuardrails] = useState<GuardrailState>({
    retention: true,
    pii: true,
    schema: false,
  });
  // Start on the preset's paired model routes so split panes always show real models immediately.
  const initialA = playgroundPresets[0].responses[0]?.modelId ?? models[0]?.id ?? "";
  const initialB = playgroundPresets[0].responses[1]?.modelId ?? models[1]?.id ?? models[0]?.id ?? "";
  const [selectA, setSelectA] = useState(initialA);
  const [selectB, setSelectB] = useState(initialB);
  const [panes, setPanes] = useState<{ a: PaneRuntime; b: PaneRuntime }>({
    a: IDLE_PANE,
    b: IDLE_PANE,
  });
  const [traceOpenA, setTraceOpenA] = useState(false);
  const [traceOpenB, setTraceOpenB] = useState(false);
  const [totals, setTotals] = useState<SessionTotals>({
    tokensIn: 0,
    tokensOut: 0,
    burn: 0,
    saved: 0,
  });
  const [statusMessage, setStatusMessage] = useState("");
  const [reduced, setReduced] = useState(false);

  const composerId = useId();
  const presetSelectId = useId();
  const streamsRef = useRef<StreamSpec[]>([]);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const reducedRef = useRef(false);

  useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      streamsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const match = window.location.hash.match(/^#model=(.+)$/);
    if (!match) return;
    const id = decodeURIComponent(match[1]);
    if (models.some((entry) => entry.id === id)) setSelectA(id);
  }, [models]);

  const preset = playgroundPresets.find((entry) => entry.id === presetId) ?? playgroundPresets[0];
  const comboA = combos.find((entry) => entry.slug === selectA);
  const comboB = combos.find((entry) => entry.slug === selectB);

  function resolveRoute(key: PaneKey): Route {
    const selection = key === "a" ? selectA : selectB;
    const combo =
      mode === "combo" ? combos.find((entry) => entry.slug === selection) ?? combos[0] : undefined;
    const modelId = combo ? combo.steps[0]?.modelId : selection;
    const fallbackModel = key === "a" ? models[0] : models[1] ?? models[0];
    return {
      combo,
      model: (modelId ? modelById[modelId] : undefined) ?? fallbackModel,
    };
  }

  const routeA = resolveRoute("a");
  const routeB = resolveRoute("b");

  const masked = maskPii(prompt);
  const shownPrompt = guardrails.pii ? masked.text : prompt;
  const inputTokens = Math.max(1, Math.ceil((systemPrompt.length + prompt.length + 16) / 4));
  // Expected reply length: the max token cap sets the budget, temperature widens it,
  // and a tighter top p shortens it. The result is clamped to the cap.
  const outputTokens = Math.max(
    24,
    Math.min(
      maxTokens,
      Math.round(
        preset.metrics.tokensOut *
          (0.4 + (0.6 * maxTokens) / 8192) *
          (0.7 + temperature * 0.3) *
          (0.85 + topP * 0.15),
      ),
    ),
  );

  function estimate(route: Route) {
    const { model } = route;
    if (!model) return { pool: 0, list: 0, saved: 0 };
    const pool = (inputTokens / 1e6) * model.poolIn + (outputTokens / 1e6) * model.poolOut;
    const list = (inputTokens / 1e6) * model.listIn + (outputTokens / 1e6) * model.listOut;
    return { pool, list, saved: Math.max(0, list - pool) };
  }

  const estimateA = estimate(routeA);
  const estimateB = estimate(routeB);

  const savedPct =
    totals.burn + totals.saved > 0
      ? (totals.saved / (totals.burn + totals.saved)) * 100
      : routeA.model?.discount ?? 0;

  function headersFor(key: PaneKey, route: Route): HeaderRow[] {
    const { model } = route;
    if (!model) return [];
    return [
      { name: "x-cortexgate-pop", value: key === "a" ? "SGP-01" : "IAD-02" },
      {
        name: "x-cortexgate-cache",
        value: strategy === "sticky-cache" || model.cache !== "None" ? "HIT" : "MISS",
      },
      { name: "x-cortexgate-savings", value: pct(model.discount, 0) },
      { name: "x-cortexgate-route", value: STRATEGY_LABEL[strategy] ?? strategy },
      { name: "x-cortexgate-retention", value: guardrails.retention ? "none" : "24h" },
      { name: "x-cortexgate-pii", value: guardrails.pii ? "redacted" : "off" },
      { name: "x-cortexgate-schema", value: guardrails.schema ? "json" : "off" },
      { name: "x-cortexgate-request", value: key === "a" ? "req_94a2f0c" : "req_5b71d18" },
    ];
  }

  function traceFor(
    route: Route,
    est: { pool: number; list: number; saved: number },
  ): TraceRow[] {
    const { model } = route;
    if (!model) return [];
    const ttft = route.combo ? route.combo.avgTtftMs : model.ttftMs;
    const streamMs = (outputTokens / Math.max(1, model.speed)) * 1000;
    return [
      { label: "Route", value: route.combo ? route.combo.slug : model.id },
      { label: "Upstream", value: model.provider },
      { label: "First token", value: ms(ttft) },
      { label: "Stream", value: ms(streamMs) },
      { label: "Tokens", value: `${inputTokens} in / ${outputTokens} out` },
      { label: "Billed", value: usd(est.pool, 5) },
      { label: "List price", value: usd(est.list, 5) },
      { label: "Saved", value: usd(est.saved, 5) },
    ];
  }

  function addLedger(items: RunLedger[]) {
    if (items.length === 0) return;
    setTotals((prev) => ({
      tokensIn: prev.tokensIn + items.reduce((sum, item) => sum + item.tokensIn, 0),
      tokensOut: prev.tokensOut + items.reduce((sum, item) => sum + item.tokensOut, 0),
      burn: prev.burn + items.reduce((sum, item) => sum + item.cost, 0),
      saved: prev.saved + items.reduce((sum, item) => sum + item.saved, 0),
    }));
  }

  function stopEverything() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamsRef.current = [];
  }

  function tick(now: number) {
    if (!mountedRef.current) return;
    const active = streamsRef.current;
    if (active.length === 0) {
      rafRef.current = null;
      return;
    }

    const next: StreamSpec[] = [];
    const finished: RunLedger[] = [];
    const partial: Partial<Record<PaneKey, PaneRuntime>> = {};

    for (const spec of active) {
      const count = reducedRef.current
        ? spec.target.length
        : Math.floor(((now - spec.startedAt) / 1000) * spec.cps);
      if (count >= spec.target.length) {
        partial[spec.key] = { text: spec.target, status: "done", language: spec.language };
        finished.push(spec.ledger);
      } else {
        partial[spec.key] = {
          text: spec.target.slice(0, Math.max(1, count)),
          status: "streaming",
          language: spec.language,
        };
        next.push(spec);
      }
    }

    streamsRef.current = next;
    setPanes((prev) => ({
      a: partial.a ?? prev.a,
      b: partial.b ?? prev.b,
    }));
    addLedger(finished);
    rafRef.current = next.length > 0 ? requestAnimationFrame(tick) : null;
  }

  function buildSpec(key: PaneKey): StreamSpec | null {
    const route = key === "a" ? routeA : routeB;
    if (!route.model) return null;
    const est = key === "a" ? estimateA : estimateB;
    const index = key === "a" ? 0 : 1;
    const exact = preset.responses.find((entry) => entry.modelId === route.model?.id);
    const chosen = exact ?? preset.responses[index % preset.responses.length];
    const target = chosen.body;

    return {
      key,
      target,
      language: chosen.language,
      cps: CHARS_PER_SECOND,
      startedAt: 0,
      ledger: {
        tokensIn: inputTokens,
        tokensOut: outputTokens,
        cost: est.pool,
        saved: est.saved,
      },
    };
  }

  function runPanes(keys: PaneKey[]) {
    if (prompt.trim().length === 0) return;

    const specs = keys
      .map((key) => buildSpec(key))
      .filter((spec): spec is StreamSpec => spec !== null);
    if (specs.length === 0) return;

    stopEverything();

    if (reduced) {
      setPanes((prev) => {
        const nextPanes = { ...prev };
        for (const spec of specs) {
          nextPanes[spec.key] = { text: spec.target, status: "done", language: spec.language };
        }
        return nextPanes;
      });
      addLedger(specs.map((spec) => spec.ledger));
      setStatusMessage("Response rendered instantly because reduced motion is on.");
      return;
    }

    setPanes((prev) => {
      const nextPanes = { ...prev };
      for (const key of ["a", "b"] as PaneKey[]) {
        if (!keys.includes(key) && prev[key].status === "streaming") {
          nextPanes[key] = { ...prev[key], status: "stopped" };
        }
      }
      for (const spec of specs) {
        nextPanes[spec.key] = { text: "", status: "streaming", language: spec.language };
      }
      return nextPanes;
    });

    const start = performance.now();
    streamsRef.current = specs.map((spec) => ({ ...spec, startedAt: start }));
    rafRef.current = requestAnimationFrame(tick);
    setStatusMessage(keys.length > 1 ? "Streaming both routes." : "Streaming one route.");
  }

  function stopPane(key: PaneKey) {
    streamsRef.current = streamsRef.current.filter((spec) => spec.key !== key);
    setPanes((prev) => {
      const current = prev[key];
      if (current.status !== "streaming") return prev;
      const stopped: PaneRuntime = { ...current, status: "stopped" };
      return key === "a" ? { ...prev, a: stopped } : { ...prev, b: stopped };
    });
    if (streamsRef.current.length === 0 && rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setStatusMessage("Stream stopped.");
  }

  function handleModeChange(next: string) {
    const nextMode = next as Mode;
    if (nextMode === mode) return;
    stopEverything();
    setMode(nextMode);
    setPanes({ a: IDLE_PANE, b: IDLE_PANE });
    if (nextMode === "combo") {
      setSelectA(combos[0]?.slug ?? "");
      setSelectB((combos[1] ?? combos[0])?.slug ?? "");
    } else {
      setSelectA(models[0]?.id ?? "");
      setSelectB(models[1]?.id ?? "");
    }
  }

  function handlePresetChange(id: string) {
    const chosen = playgroundPresets.find((entry) => entry.id === id);
    if (!chosen) return;
    setPresetId(chosen.id);
    setPrompt(chosen.prompt);
    setSystemPrompt(chosen.systemPrompt);
    if (mode !== "combo") {
      const first = chosen.responses[0];
      const second = chosen.responses[1] ?? first;
      setSelectA(first.modelId);
      setSelectB(second.modelId);
    }
    setStatusMessage(`Preset ${chosen.name} loaded into the composer.`);
  }

  function handleClear() {
    stopEverything();
    setPanes({ a: IDLE_PANE, b: IDLE_PANE });
    setPrompt("");
    setTotals({ tokensIn: 0, tokensOut: 0, burn: 0, saved: 0 });
    setTraceOpenA(false);
    setTraceOpenB(false);
    setStatusMessage("Session cleared.");
  }

  function handleExport() {
    const payload = {
      mode,
      preset: preset.id,
      systemPrompt,
      prompt,
      settings: { strategy, temperature, maxTokens, topP, guardrails },
      routes: {
        a: { selection: selectA, model: routeA.model?.id ?? "", cost: estimateA.pool },
        b: { selection: selectB, model: routeB.model?.id ?? "", cost: estimateB.pool },
      },
      responses: { a: panes.a, b: panes.b },
      headers: { a: headersFor("a", routeA), b: headersFor("b", routeB) },
      totals,
      preview: true,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cortexgate-playground-session.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage("Session exported as JSON.");
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      runPanes(mode === "single" ? ["a"] : ["a", "b"]);
    }
  }

  function handleGuardrail(key: GuardrailKey, value: boolean) {
    setGuardrails((prev) => {
      if (key === "retention") return { ...prev, retention: value };
      if (key === "pii") return { ...prev, pii: value };
      return { ...prev, schema: value };
    });
  }

  const modelOptions: PaneOption[] = models.map((model) => ({
    value: model.id,
    label: model.name,
    hint: model.id,
    badge: `${usd(model.poolIn, 2)}/1M`,
    provider: model.provider,
  }));
  const comboOptions: PaneOption[] = combos.map((combo) => ({
    value: combo.slug,
    label: combo.slug,
    hint: `${combo.name} · ${combo.steps.length} steps`,
    badge: `-${Math.round(combo.avgDiscountPct)}%`,
  }));
  const paneOptions = mode === "combo" ? comboOptions : modelOptions;
  const twoPanes = mode !== "single";
  const canRun = prompt.trim().length > 0;
  const streaming = panes.a.status === "streaming" || panes.b.status === "streaming";
  const bothDone = twoPanes && panes.a.status === "done" && panes.b.status === "done";
  const ttftA = routeA.combo ? routeA.combo.avgTtftMs : routeA.model?.ttftMs ?? 9999;
  const ttftB = routeB.combo ? routeB.combo.avgTtftMs : routeB.model?.ttftMs ?? 9999;
  const winnerA =
    bothDone && ttftA < ttftB
      ? "Fastest"
      : bothDone && estimateA.pool < estimateB.pool
        ? "Lowest cost"
        : null;
  const winnerB =
    bothDone && ttftB < ttftA
      ? "Fastest"
      : bothDone && estimateB.pool < estimateA.pool
        ? "Lowest cost"
        : null;
  const combinedEst = twoPanes ? estimateA.pool + estimateB.pool : estimateA.pool;
  const statusLine = streaming
    ? `Streaming ${panes.a.status === "streaming" && panes.b.status === "streaming" ? "both routes" : "one route"}`
    : `${STRATEGY_LABEL[strategy] ?? strategy} · ${mode === "single" ? "1 route" : "2 routes"}`;

  return (
    <div className={styles.workspace}>
      <h1 className="cg-visually-hidden">Playground arena</h1>
      <p className={styles.sr} role="status" aria-live="polite">
        {statusMessage}
      </p>

      <div className={styles.toolbar}>
        <Tabs
          items={[
            { id: "single", label: "Single chat" },
            { id: "split", label: "Side by side" },
            { id: "combo", label: "Combo tester" },
          ]}
          value={mode}
          onChange={handleModeChange}
          ariaLabel="Playground mode"
          size="sm"
          className={styles.toolbarTabs}
        />

        <span className={styles.sr} id={presetSelectId}>
          Preset
        </span>
        <SelectMenu
          ariaLabelledBy={presetSelectId}
          size="sm"
          minMenuWidth={240}
          className={styles.presetSelect}
          value={preset.id}
          onChange={handlePresetChange}
          options={playgroundPresets.map((entry) => ({
            value: entry.id,
            label: entry.name,
            badge: `~${entry.metrics.tokensOut} tok`,
          }))}
        />

        <button
          type="button"
          className={classNames("btn", "btn-outline", styles.toolbarButton)}
          onClick={handleClear}
        >
          Clear
        </button>
        <button
          type="button"
          className={classNames("btn", "btn-outline", styles.toolbarButton)}
          onClick={handleExport}
        >
          Export JSON
        </button>

        <p className={styles.toolbarStatus} data-live={streaming ? "true" : "false"}>
          {statusLine}
        </p>
      </div>

      <div className={styles.body}>
        <SettingsRail
          systemPrompt={systemPrompt}
          onSystemPrompt={setSystemPrompt}
          strategy={strategy}
          onStrategy={setStrategy}
          temperature={temperature}
          onTemperature={setTemperature}
          maxTokens={maxTokens}
          onMaxTokens={setMaxTokens}
          topP={topP}
          onTopP={setTopP}
          guardrails={guardrails}
          onGuardrail={handleGuardrail}
          session={{
            tokensIn: totals.tokensIn,
            tokensOut: totals.tokensOut,
            burn: totals.burn,
            saved: totals.saved,
            savedPct,
            projected: estimateA.pool,
            projectedIn: inputTokens,
            projectedOut: outputTokens,
          }}
        />

        <div className={styles.arenaColumn}>
          <div
            id={`panel-${mode}`}
            role="tabpanel"
            aria-labelledby={`tab-${mode}`}
            className={styles.arenaRegion}
          >
            {mode === "combo" ? (
              <div className={styles.chainGrid}>
                {(["a", "b"] as PaneKey[]).map((key) => {
                  const combo = key === "a" ? comboA : comboB;
                  if (!combo) return null;
                  return (
                    <section
                      className={styles.chain}
                      key={key}
                      aria-label={`Combo chain ${key.toUpperCase()}`}
                    >
                      <div className={styles.chainHead}>
                        <h2 className={styles.chainTitle}>
                          {key === "a" ? "Pane A chain" : "Pane B chain"} · {combo.slug}
                        </h2>
                        <span className={styles.chainMeta}>
                          {pct(combo.avgDiscountPct)} below list · {ms(combo.avgTtftMs)} median
                        </span>
                      </div>
                      {combo.steps.map((step) => (
                        <div className={styles.chainRow} key={`${combo.id}-${step.modelId}`}>
                          <span className={styles.chainRole}>{step.role}</span>
                          <span className={styles.chainModel}>
                            {modelById[step.modelId]?.name ?? step.modelId}
                          </span>
                          <span className={styles.chainTrigger}>{step.trigger}</span>
                        </div>
                      ))}
                    </section>
                  );
                })}
              </div>
            ) : null}

            <div className={classNames(styles.arena, twoPanes ? styles.arenaSplit : styles.arenaSingle)}>
              <ArenaPane
                paneLabel="Pane A"
                accent="blue"
                assistantLabel={
                  routeA.combo
                    ? `${routeA.combo.slug} (${routeA.model?.name ?? "primary"})`
                    : routeA.model?.name ?? "Model A"
                }
                options={paneOptions}
                value={routeA.combo ? routeA.combo.slug : routeA.model?.id ?? selectA}
                onSelect={setSelectA}
                poolBadge={
                  routeA.combo ? "COMBO ROUTE" : (routeA.model?.nodes ?? 0) >= 800 ? "ACTIVE POOL" : "DIRECT POOL"
                }
                routeLabel={STRATEGY_LABEL[strategy] ?? strategy}
                winnerTag={winnerA}
                modelSpecs={routeA.model}
                metrics={{
                  ttftMs: routeA.combo ? routeA.combo.avgTtftMs : routeA.model?.ttftMs ?? 0,
                  speed: routeA.model?.speed ?? 0,
                  cost: estimateA.pool,
                }}
                prompt={shownPrompt}
                response={panes.a}
                headers={headersFor("a", routeA)}
                trace={traceFor(routeA, estimateA)}
                traceOpen={traceOpenA}
                onToggleTrace={() => setTraceOpenA((open) => !open)}
                onStop={() => stopPane("a")}
                onRegenerate={() => runPanes(["a"])}
                canRun={canRun}
                emptyHint="Ready in comparison split. Adjust sliders on the left or send your prompt below."
              />

              {twoPanes ? (
                <ArenaPane
                  paneLabel="Pane B"
                  accent="coral"
                  assistantLabel={
                    routeB.combo
                      ? `${routeB.combo.slug} (${routeB.model?.name ?? "primary"})`
                      : routeB.model?.name ?? "Model B"
                  }
                  options={paneOptions}
                  value={routeB.combo ? routeB.combo.slug : routeB.model?.id ?? selectB}
                  onSelect={setSelectB}
                  poolBadge={
                    routeB.combo ? "COMBO ROUTE" : (routeB.model?.nodes ?? 0) >= 800 ? "ACTIVE POOL" : "DIRECT POOL"
                  }
                  routeLabel={STRATEGY_LABEL[strategy] ?? strategy}
                  winnerTag={winnerB}
                  modelSpecs={routeB.model}
                  metrics={{
                    ttftMs: routeB.combo ? routeB.combo.avgTtftMs : routeB.model?.ttftMs ?? 0,
                    speed: routeB.model?.speed ?? 0,
                    cost: estimateB.pool,
                  }}
                  prompt={shownPrompt}
                  response={panes.b}
                  headers={headersFor("b", routeB)}
                  trace={traceFor(routeB, estimateB)}
                  traceOpen={traceOpenB}
                  onToggleTrace={() => setTraceOpenB((open) => !open)}
                  onStop={() => stopPane("b")}
                  onRegenerate={() => runPanes(["b"])}
                  canRun={canRun}
                  emptyHint="Side-by-side benchmark target using the identical prompt, guardrails, and sampling budget."
                />
              ) : null}
            </div>
          </div>

          <form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault();
              runPanes(mode === "single" ? ["a"] : ["a", "b"]);
            }}
          >
            <div className={styles.composerCard}>
              <div className={styles.composerTop}>
                <div className={styles.composerChips} role="group" aria-label="Quick prompts">
                  {playgroundPresets.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={classNames(
                        styles.starterChip,
                        preset.id === item.id && styles.starterChipActive,
                      )}
                      onClick={() => handlePresetChange(item.id)}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
                <span className={styles.costEstimate}>
                  Est. {usd(combinedEst, 5)}
                </span>
              </div>

              <label className={styles.sr} htmlFor={composerId}>
                Prompt
              </label>
              <textarea
                id={composerId}
                className={styles.composerInput}
                value={prompt}
                onChange={(event) => setPrompt(event.currentTarget.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder="Write or paste a prompt to benchmark routes side by side..."
              />

              <div className={styles.composerBar}>
                <div className={styles.composerMeta}>
                  <span className={styles.tokBadge}>~{inputTokens} in</span>
                  <span className={styles.tokBadge}>~{outputTokens} out</span>
                  <span className={styles.guardChip} data-active={guardrails.retention ? "ok" : "off"}>
                    Zero retention: {guardrails.retention ? "ON" : "OFF"}
                  </span>
                  <span className={styles.guardChip} data-active={guardrails.pii ? "info" : "off"}>
                    PII scrub: {guardrails.pii ? (masked.count > 0 ? `${masked.count} masked` : "ON") : "OFF"}
                  </span>
                  <span className={styles.guardChip} data-active={guardrails.schema ? "info" : "off"}>
                    Schema: {guardrails.schema ? "JSON" : "Free"}
                  </span>
                </div>

                <div className={styles.composerActions}>
                  <span className={styles.keyHint}>
                    <kbd className={styles.kbd}>⌘</kbd>
                    <span>+</span>
                    <kbd className={styles.kbd}>Enter</kbd>
                  </span>
                  <button
                    type="submit"
                    className={classNames("btn", "btn-solid", styles.runButton)}
                    disabled={!canRun}
                  >
                    {streaming
                      ? "Re-run stream"
                      : mode === "single"
                        ? "Run model"
                        : "Run both models"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
