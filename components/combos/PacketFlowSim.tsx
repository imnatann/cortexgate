"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/app/combos/combos.module.css";

export type FaultMode = "normal" | "rate429" | "spike" | "burst";

interface StepRef {
  modelId: string;
}

interface Packet {
  t: number;
  speed: number;
  targetIdx: number;
  jitter: number;
}

interface SimEvent {
  id: number;
  time: string;
  tag: string;
  tone: "ok" | "warn" | "err";
  detail: string;
}

interface PacketFlowSimProps {
  comboSlug: string;
  steps: StepRef[];
  fault: FaultMode;
  onFaultChange: (mode: FaultMode) => void;
}

const MODE_LABELS: Record<FaultMode, string> = {
  normal: "Nominal primary lock · continuous prefix affinity",
  rate429: "429 Upstream Failover · deterministic edge reroute",
  spike: "Latency Hedge (>850ms) · dual-flight speculative race",
  burst: "4x Burst Overflow · weighted load distribution",
};

function shortStepLabel(step: StepRef | undefined, fallback: string): string {
  if (!step) return fallback;
  const parts = step.modelId.split("/");
  return parts[parts.length - 1] || step.modelId;
}

function bezierPoint(
  t: number,
  x0: number,
  y0: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x3: number,
  y3: number,
) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const x = mt2 * mt * x0 + 3 * mt2 * t * cx1 + 3 * mt * t2 * cx2 + t2 * t * x3;
  const y = mt2 * mt * y0 + 3 * mt2 * t * cy1 + 3 * mt * t2 * cy2 + t2 * t * y3;
  return { x, y };
}

export default function PacketFlowSim({
  comboSlug,
  steps,
  fault,
  onFaultChange,
}: PacketFlowSimProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const packetsRef = useRef<Packet[]>([]);
  const eventSeqRef = useRef(1);
  const [events, setEvents] = useState<SimEvent[]>([
    {
      id: 1,
      time: "14:02:11",
      tag: "ROUTE",
      tone: "ok",
      detail: `Primary step locked for ${comboSlug} (214ms TTFT)`,
    },
    {
      id: 2,
      time: "14:02:14",
      tag: "CACHE",
      tone: "ok",
      detail: "Prefix cache hit 68% (-$0.0041 saved)",
    },
  ]);

  const primaryLabel = shortStepLabel(steps[0], "gpt-4.1-mini");
  const fallbackLabel = shortStepLabel(steps[1] ?? steps[0], "qwen-3-max");
  const backupLabel = shortStepLabel(steps[2], "");
  const destCount = backupLabel ? 3 : 2;

  useEffect(() => {
    const seq = ++eventSeqRef.current;
    const now = new Date();
    const stamp = now.toTimeString().slice(0, 8);
    const burstTarget = backupLabel || fallbackLabel;
    const entry: SimEvent =
      fault === "rate429"
        ? {
            id: seq,
            time: stamp,
            tag: "429 -> REROUTE",
            tone: "err",
            detail: `${primaryLabel} rate-limited · rerouted to ${fallbackLabel} in 4ms`,
          }
        : fault === "spike"
          ? {
              id: seq,
              time: stamp,
              tag: "HEDGE",
              tone: "warn",
              detail: `TTFT >850ms on ${primaryLabel} · hedged race won by ${fallbackLabel}`,
            }
          : fault === "burst"
            ? {
                id: seq,
                time: stamp,
                tag: "BURST 4X",
                tone: "warn",
                detail: `Overflow fanned across ${primaryLabel}, ${fallbackLabel}${backupLabel ? ` & ${burstTarget}` : ""}`,
              }
            : {
                id: seq,
                time: stamp,
                tag: "NOMINAL",
                tone: "ok",
                detail: `${comboSlug} settled on ${primaryLabel} · 99.98% SLA`,
              };

    setEvents((prev) => [entry, ...prev].slice(0, 4));
  }, [fault, comboSlug, primaryLabel, fallbackLabel, backupLabel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let visible = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 },
    );
    io.observe(canvas);

    packetsRef.current = Array.from({ length: 18 }, (_, idx) => ({
      t: (idx / 18) % 1,
      speed: 0.0052 + (idx % 4) * 0.001,
      targetIdx:
        fault === "normal"
          ? 0
          : fault === "rate429"
            ? 1
            : idx % destCount,
      jitter: ((idx % 3) - 1) * 1.2,
    }));

    const render = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width < 20 || height < 20) {
        if (!reduced) raf = window.requestAnimationFrame(render);
        return;
      }

      const cs = getComputedStyle(document.documentElement);
      const ink = cs.getPropertyValue("--ink-primary").trim() || "#141413";
      const muted = cs.getPropertyValue("--ink-muted").trim() || "#66645F";
      const blue = cs.getPropertyValue("--accent-blue").trim() || "#1B6BFF";
      const coral = cs.getPropertyValue("--accent-coral").trim() || "#E06B38";
      const okInk = cs.getPropertyValue("--status-ok-ink").trim() || "#047857";
      const border = cs.getPropertyValue("--border-strong").trim() || "#CFCBC2";
      const subtle = cs.getPropertyValue("--border-subtle").trim() || "#EEECE7";
      const surface = cs.getPropertyValue("--bg-surface").trim() || "#FFFFFF";

      ctx.clearRect(0, 0, width, height);

      // Subtle blueprint coordinate dot matrix
      ctx.save();
      ctx.fillStyle = subtle;
      const gridStep = 18;
      for (let gx = 12; gx < width; gx += gridStep) {
        for (let gy = 12; gy < height; gy += gridStep) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }
      ctx.restore();

      const nodeW = width < 400 ? 106 : 132;
      const nodeH = 42;
      const startX = Math.max(nodeW * 0.5 + 14, width * 0.17);
      const endX = Math.min(width - nodeW * 0.5 - 14, width * 0.82);
      const laneStartX = startX + nodeW * 0.5;
      const laneEndX = endX - nodeW * 0.5;
      const midY = height * 0.5;

      const destYs =
        destCount === 3
          ? [height * 0.2, height * 0.5, height * 0.8]
          : [height * 0.28, height * 0.72];

      const destMeta = [
        {
          label: primaryLabel,
          status:
            fault === "rate429"
              ? "429 QUOTA HIT"
              : fault === "spike"
                ? "SLOW >850MS"
                : "PRIMARY · 94%",
          color: fault === "rate429" ? coral : blue,
          active: fault === "normal" || fault === "burst" || fault === "spike",
        },
        {
          label: fallbackLabel,
          status:
            fault === "normal"
              ? "STANDBY · WARM"
              : fault === "rate429"
                ? "FAILOVER · 4MS"
                : "HEDGED · ACTIVE",
          color: fault === "normal" ? border : okInk,
          active: fault !== "normal",
        },
        ...(destCount === 3
          ? [
              {
                label: backupLabel,
                status: fault === "burst" ? "OVERFLOW · 20%" : "STANDBY · #3",
                color: fault === "burst" ? blue : border,
                active: fault === "burst",
              },
            ]
          : []),
      ];

      // Ambient glow behind active destination
      const activeGlowIdx = fault === "rate429" ? 1 : 0;
      const glowY = destYs[activeGlowIdx] ?? midY;
      const glowColor = fault === "rate429" ? okInk : blue;
      const glowGrad = ctx.createRadialGradient(endX, glowY, 4, endX, glowY, 84);
      glowGrad.addColorStop(0, fault === "rate429" ? "rgba(4, 120, 87, 0.14)" : "rgba(27, 107, 255, 0.13)");
      glowGrad.addColorStop(1, "rgba(27, 107, 255, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(endX, glowY, 84, 0, Math.PI * 2);
      ctx.fill();

      // Bezier fiber curves + glowing under-strokes + arrowheads
      const cx1 = laneStartX + (laneEndX - laneStartX) * 0.42;
      const cx2 = laneStartX + (laneEndX - laneStartX) * 0.56;

      destYs.forEach((dy, idx) => {
        const meta = destMeta[idx]!;
        const isFaultPrimary = idx === 0 && fault === "rate429";
        const isActive = meta.active;

        // Glow under-stroke on active channels
        if (isActive && !isFaultPrimary) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(laneStartX, midY);
          ctx.bezierCurveTo(cx1, midY, cx2, dy, laneEndX, dy);
          ctx.strokeStyle = meta.color;
          ctx.globalAlpha = 0.14;
          ctx.lineWidth = 7;
          ctx.stroke();
          ctx.restore();
        }

        // Core fiber line
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(laneStartX, midY);
        ctx.bezierCurveTo(cx1, midY, cx2, dy, laneEndX - 4, dy);
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = isActive ? 2.2 : 1.3;
        if (!isActive || isFaultPrimary) {
          ctx.setLineDash([5, 4]);
          if (!reduced) {
            ctx.lineDashOffset = -(now * 0.02);
          }
        }
        ctx.stroke();
        ctx.restore();

        // Crisp chevron socket tip
        ctx.save();
        ctx.fillStyle = meta.color;
        ctx.beginPath();
        ctx.moveTo(laneEndX, dy);
        ctx.lineTo(laneEndX - 7, dy - 3.5);
        ctx.lineTo(laneEndX - 5.5, dy);
        ctx.lineTo(laneEndX - 7, dy + 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // Flowing optical packets with tapered trails
      const spawnRate = fault === "burst" ? 1.75 : fault === "spike" ? 0.78 : 1;
      for (let i = 0; i < packetsRef.current.length; i++) {
        const p = packetsRef.current[i]!;
        if (!reduced) {
          p.t += p.speed * spawnRate;
          if (p.t >= 1) {
            p.t = 0;
            if (fault === "rate429") p.targetIdx = 1;
            else if (fault === "spike") p.targetIdx = i % 2 === 0 ? 1 : 0;
            else if (fault === "burst") p.targetIdx = i % destCount;
            else p.targetIdx = 0;
          }
        }

        const safeIdx = Math.min(p.targetIdx, destYs.length - 1);
        const dy = destYs[safeIdx]!;
        const pColor =
          safeIdx === 0
            ? fault === "rate429"
              ? coral
              : blue
            : safeIdx === 1
              ? fault === "normal"
                ? muted
                : okInk
              : blue;

        // Draw comet trail
        for (let step = 3; step >= 0; step--) {
          const sampleT = Math.max(0, p.t - step * 0.022);
          const pos = bezierPoint(sampleT, laneStartX, midY, cx1, midY, cx2, dy, laneEndX - 4, dy);
          const py = pos.y + p.jitter;
          if (step === 0) {
            ctx.save();
            ctx.globalAlpha = 0.22;
            ctx.fillStyle = pColor;
            ctx.beginPath();
            ctx.arc(pos.x, py, 6.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(pos.x, py, fault === "burst" ? 3.4 : 2.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.save();
            ctx.globalAlpha = 0.28 - step * 0.06;
            ctx.fillStyle = pColor;
            ctx.beginPath();
            ctx.arc(pos.x, py, 2.5 - step * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      const drawNode = (
        x: number,
        y: number,
        title: string,
        badge: string,
        accent: string,
        isHighlighted: boolean,
        dotColor?: string,
      ) => {
        const left = x - nodeW / 2;
        const top = y - nodeH / 2;
        ctx.save();
        if (isHighlighted) {
          ctx.shadowColor = accent === coral ? "rgba(224, 107, 56, 0.18)" : "rgba(27, 107, 255, 0.16)";
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 2;
        }
        ctx.fillStyle = surface;
        ctx.strokeStyle = accent;
        ctx.lineWidth = isHighlighted ? 1.5 : 1.1;
        ctx.beginPath();
        ctx.roundRect(left, top, nodeW, nodeH, 9);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.stroke();

        // Subtle left status strip pill dot
        const pulse = !reduced && dotColor ? 0.65 + 0.35 * Math.sin(now * 0.005) : 1;
        if (dotColor) {
          ctx.fillStyle = dotColor;
          ctx.globalAlpha = pulse;
          ctx.beginPath();
          ctx.arc(left + 12, y - 5, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = ink;
        ctx.font = "600 11px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(title.slice(0, 16), x + (dotColor ? 3 : 0), y - 2);

        ctx.fillStyle = isHighlighted && accent !== border ? accent : muted;
        ctx.font = "500 9.5px 'JetBrains Mono', monospace";
        ctx.fillText(badge, x, y + 12);
        ctx.restore();
      };

      const pulseY = reduced ? 0 : Math.sin(now * 0.0035) * 0.6;
      drawNode(startX, midY + pulseY, "GATEWAY INGRESS", `${steps.length} STEP CHAIN`, ink, true, glowColor);
      destYs.forEach((dy, idx) => {
        const meta = destMeta[idx]!;
        drawNode(
          endX,
          dy,
          meta.label,
          meta.status,
          meta.color,
          meta.active,
          meta.active ? meta.color : undefined,
        );
      });

      if (!reduced && visible) {
        raf = window.requestAnimationFrame(render);
      }
    };

    if (reduced) {
      render(0);
    } else {
      raf = window.requestAnimationFrame(render);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      io.disconnect();
    };
  }, [fault, primaryLabel, fallbackLabel, backupLabel, destCount, steps.length]);

  return (
    <section className={`cg-card ${styles.simCard}`} aria-label="Real-time packet flow simulator">
      <div className={styles.simHead}>
        <div className={styles.simTitleWrap}>
          <span className="status-dot" aria-hidden="true" />
          <div>
            <h2 className={styles.simTitle}>Real-Time Packet Flow</h2>
            <p className={styles.simSub}>{MODE_LABELS[fault]}</p>
          </div>
        </div>

        <div className={styles.chaosBar} role="group" aria-label="Fault injection triggers">
          <button
            type="button"
            className={`${styles.chaosBtn} ${fault === "normal" ? styles.chaosBtnActive : ""}`}
            onClick={() => onFaultChange("normal")}
          >
            Normal
          </button>
          <button
            type="button"
            className={`${styles.chaosBtn} ${fault === "rate429" ? styles.chaosBtnActive : ""}`}
            onClick={() => onFaultChange(fault === "rate429" ? "normal" : "rate429")}
          >
            429 Fault
          </button>
          <button
            type="button"
            className={`${styles.chaosBtn} ${fault === "spike" ? styles.chaosBtnActive : ""}`}
            onClick={() => onFaultChange(fault === "spike" ? "normal" : "spike")}
          >
            TTFT Spike
          </button>
          <button
            type="button"
            className={`${styles.chaosBtn} ${fault === "burst" ? styles.chaosBtnActive : ""}`}
            onClick={() => onFaultChange(fault === "burst" ? "normal" : "burst")}
          >
            4x Burst
          </button>
        </div>
      </div>

      <div className={styles.simCanvasWrap}>
        <canvas
          ref={canvasRef}
          className={styles.simCanvas}
          aria-label={`Animated routing graph showing packets moving from Gateway Ingress to ${primaryLabel} and fallback ${fallbackLabel}`}
        />
      </div>

      <ul className={styles.simEvents} aria-live="polite" aria-label="Simulated routing decisions">
        {events.map((ev) => (
          <li key={ev.id} className={styles.simEventRow}>
            <span className={styles.simEventTime}>{ev.time}</span>
            <span className={styles.simEventTag} data-tone={ev.tone}>
              {ev.tag}
            </span>
            <span className={styles.simEventDetail}>{ev.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
