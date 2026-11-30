"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Pop, StatusRegion } from "@/lib/data";
import { ms, pct } from "@/lib/format";
import { POP_DISPLAY_ORDER, POP_GEO_META } from "@/lib/statusMetadata";
import {
  interpolateGreatCircle,
  projectNaturalEarth,
  WORLD_COUNTRIES_PATH,
  WORLD_GRATICULE_PATH,
  WORLD_LAND_PATH,
  WORLD_VIEWBOX_HEIGHT,
  WORLD_VIEWBOX_WIDTH,
} from "@/lib/worldAtlas";
import styles from "./EdgeWorldMap.module.css";

interface EdgeWorldMapProps {
  pops: Pop[];
  regions: StatusRegion[];
  selectedPop: string;
  onSelectPop: (code: string) => void;
}

interface PopNodeView {
  code: string;
  city: string;
  region: string;
  p99Ms: number;
  uptimePct: number;
  poolNodes: number;
  medianTtftMs: number;
  coords: readonly [number, number];
  point: readonly [number, number];
  labelOffset: readonly [number, number];
  peers: readonly { to: string; rtt: number }[];
}

export default function EdgeWorldMap({
  pops,
  regions,
  selectedPop,
  onSelectPop,
}: EdgeWorldMapProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mapTheme, setMapTheme] = useState<"paper" | "noc">("paper");
  const [autoCycle, setAutoCycle] = useState(true);
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  const nodes = useMemo<PopNodeView[]>(() => {
    const regionMap = new Map(regions.map((item) => [item.pop, item]));
    const popMap = new Map(pops.map((item) => [item.code, item]));

    return POP_DISPLAY_ORDER.map((code) => {
      const pop = popMap.get(code);
      const reg = regionMap.get(code);
      const geo = POP_GEO_META[code];
      const coords = geo?.coords ?? ([0, 20] as const);
      return {
        code,
        city: pop?.city ?? reg?.city ?? code,
        region: pop?.region ?? "global",
        p99Ms: reg?.p99Ms ?? pop?.p99Ms ?? 3.8,
        uptimePct: pop?.uptimePct ?? reg?.uptimePct ?? 99.998,
        poolNodes: reg?.poolNodes ?? 1500,
        medianTtftMs: reg?.medianTtftMs ?? 112,
        coords,
        point: projectNaturalEarth(coords[0], coords[1]),
        labelOffset: geo?.labelOffset ?? ([0, -14] as const),
        peers: geo?.peers ?? [],
      };
    });
  }, [pops, regions]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.code, n])), [nodes]);
  const activeNode = nodeMap.get(selectedPop) ?? nodes[0];
  const hoveredNode = hoveredCode ? nodeMap.get(hoveredCode) ?? null : null;
  const activePeerSet = useMemo(
    () => new Set(activeNode?.peers.map((p) => p.to) ?? []),
    [activeNode],
  );

  // Auto-cycle PoP selection every 4.5s while ON and not hovering a pin.
  useEffect(() => {
    if (!autoCycle || hoveredCode) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const id = window.setInterval(() => {
      const idx = nodes.findIndex((n) => n.code === selectedPop);
      const next = nodes[(idx + 1) % nodes.length];
      if (next) onSelectPop(next.code);
    }, 4500);
    return () => window.clearInterval(id);
  }, [autoCycle, hoveredCode, nodes, selectedPop, onSelectPop]);

  // 60fps canvas renderer for geodesic spherical SLERP arcs, flowing packets, RTT pills, and radar ping.
  useEffect(() => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    if (!viewport || !canvas || !activeNode) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let raf = 0;
    let visible = true;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;

    const syncSize = () => {
      const rect = viewport.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();

    const ro = "ResizeObserver" in window ? new ResizeObserver(syncSize) : null;
    ro?.observe(viewport);
    window.addEventListener("resize", syncSize);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 },
    );
    io.observe(viewport);

    // Map SVG viewBox coords -> canvas CSS pixels accounting for preserveAspectRatio="xMidYMid meet".
    const toPixel = (svgPt: readonly [number, number]): [number, number] => {
      const scale = Math.min(width / WORLD_VIEWBOX_WIDTH, height / WORLD_VIEWBOX_HEIGHT);
      const ox = (width - WORLD_VIEWBOX_WIDTH * scale) / 2;
      const oy = (height - WORLD_VIEWBOX_HEIGHT * scale) / 2;
      return [svgPt[0] * scale + ox, svgPt[1] * scale + oy];
    };

    const sampleArcPoints = (
      fromCoords: readonly [number, number],
      toCoords: readonly [number, number],
      steps = 44,
    ): [number, number][] => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= steps; i++) {
        const [lon, lat] = interpolateGreatCircle(fromCoords, toCoords, i / steps);
        pts.push(toPixel(projectNaturalEarth(lon, lat)));
      }
      return pts;
    };

    const tracePolylineWithoutJumps = (pts: [number, number][]) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [px, py] = pts[i];
        if (i === 0) {
          ctx.moveTo(px, py);
          continue;
        }
        const prev = pts[i - 1];
        if (Math.hypot(px - prev[0], py - prev[1]) > width * 0.45) {
          ctx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
        }
      }
    };

    const backgroundPairs: Array<[string, string]> = [
      ["SFO-01", "IAD-02"],
      ["IAD-02", "LON-01"],
      ["LON-01", "FRA-01"],
      ["FRA-01", "DXB-01"],
      ["DXB-01", "BOM-01"],
      ["BOM-01", "SGP-01"],
      ["SGP-01", "TYO-01"],
      ["SGP-01", "SYD-01"],
      ["IAD-02", "GRU-01"],
    ];

    const drawFrame = (timestamp: number) => {
      if (width < 10 || height < 10) return;
      ctx.clearRect(0, 0, width, height);

      const isNoc = mapTheme === "noc";
      const t = reduced ? 0.35 : timestamp * 0.001;

      // 1. Subtle ambient backbone dashed links
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = isNoc ? "rgba(148, 163, 184, 0.20)" : "rgba(100, 116, 139, 0.22)";
      for (const [aCode, bCode] of backgroundPairs) {
        const a = nodeMap.get(aCode);
        const b = nodeMap.get(bCode);
        if (!a || !b) continue;
        const pts = sampleArcPoints(a.coords, b.coords, 28);
        tracePolylineWithoutJumps(pts);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Active luminous great-circle peer arcs + traveling telemetry packets + RTT badges
      activeNode.peers.forEach((peer, index) => {
        const target = nodeMap.get(peer.to);
        if (!target) return;

        const pts = sampleArcPoints(activeNode.coords, target.coords, 44);
        const pStart = pts[0];
        const pEnd = pts[pts.length - 1];

        const grad = ctx.createLinearGradient(pStart[0], pStart[1], pEnd[0], pEnd[1]);
        if (isNoc) {
          grad.addColorStop(0, "rgba(56, 189, 248, 0.92)");
          grad.addColorStop(0.55, "rgba(129, 140, 248, 0.72)");
          grad.addColorStop(1, "rgba(251, 146, 60, 0.85)");
        } else {
          grad.addColorStop(0, "rgba(27, 107, 255, 0.86)");
          grad.addColorStop(0.55, "rgba(56, 189, 248, 0.72)");
          grad.addColorStop(1, "rgba(224, 107, 56, 0.85)");
        }

        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = grad;
        tracePolylineWithoutJumps(pts);
        ctx.stroke();

        // Luminous traveling data packet along SLERP trajectory
        const progress = (t * 0.42 + index * 0.22) % 1;
        const [pktLon, pktLat] = interpolateGreatCircle(activeNode.coords, target.coords, progress);
        const [px, py] = toPixel(projectNaturalEarth(pktLon, pktLat));

        const glowRadius = 11;
        const pktGlow = ctx.createRadialGradient(px, py, 0, px, py, glowRadius);
        pktGlow.addColorStop(0, isNoc ? "rgba(56, 189, 248, 0.9)" : "rgba(27, 107, 255, 0.8)");
        pktGlow.addColorStop(1, "rgba(27, 107, 255, 0)");
        ctx.fillStyle = pktGlow;
        ctx.beginPath();
        ctx.arc(px, py, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(px, py, 2.7, 0, Math.PI * 2);
        ctx.fill();

        // Compact mid-arc RTT micro badge
        const mid = pts[Math.floor(pts.length / 2)];
        if (mid) {
          const label = `${peer.rtt}ms`;
          ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
          const tw = ctx.measureText(label).width;
          const bw = tw + 10;
          const bh = 16;
          const bx = mid[0] - bw / 2;
          const by = mid[1] - bh / 2;

          ctx.fillStyle = isNoc ? "rgba(15, 23, 42, 0.92)" : "rgba(255, 255, 255, 0.94)";
          ctx.strokeStyle = isNoc ? "rgba(56, 189, 248, 0.36)" : "rgba(27, 107, 255, 0.28)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isNoc ? "#7dd3fc" : "#1b6bff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, mid[0], mid[1] + 0.5);
        }
        ctx.restore();
      });

      // 3. Expanding radar wave ring around selected PoP
      const [ax, ay] = toPixel(activeNode.point);
      const ringProgress = reduced ? 0.5 : (t * 0.72) % 1;
      const radius = 8 + ringProgress * 22;
      const alpha = Math.max(0, 0.52 * (1 - ringProgress));

      ctx.save();
      ctx.beginPath();
      ctx.arc(ax, ay, radius, 0, Math.PI * 2);
      ctx.strokeStyle = isNoc
        ? `rgba(56, 189, 248, ${alpha.toFixed(2)})`
        : `rgba(27, 107, 255, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    };

    const tick = (ts: number) => {
      if (visible && viewport.offsetParent !== null) {
        drawFrame(ts);
      }
      if (!reduced) {
        raf = requestAnimationFrame(tick);
      }
    };

    const onMotionChange = () => {
      reduced = motionQuery.matches;
      cancelAnimationFrame(raf);
      if (reduced) {
        drawFrame(0);
      } else {
        raf = requestAnimationFrame(tick);
      }
    };
    motionQuery.addEventListener("change", onMotionChange);

    if (reduced) {
      drawFrame(0);
    } else {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io.disconnect();
      window.removeEventListener("resize", syncSize);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, [activeNode, mapTheme, nodeMap]);

  function handlePinHover(code: string, clientX: number, clientY: number) {
    setHoveredCode(code);
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rawX = clientX - rect.left + 14;
    const rawY = clientY - rect.top - 12;
    const clampedX = Math.min(Math.max(12, rawX), Math.max(12, rect.width - 210));
    const clampedY = Math.min(Math.max(12, rawY), Math.max(12, rect.height - 140));
    setHoverPos({ x: clampedX, y: clampedY });
  }

  function handlePinFocus(node: PopNodeView) {
    setHoveredCode(node.code);
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scale = Math.min(rect.width / WORLD_VIEWBOX_WIDTH, rect.height / WORLD_VIEWBOX_HEIGHT);
    const ox = (rect.width - WORLD_VIEWBOX_WIDTH * scale) / 2;
    const oy = (rect.height - WORLD_VIEWBOX_HEIGHT * scale) / 2;
    const px = node.point[0] * scale + ox + 14;
    const py = node.point[1] * scale + oy - 12;
    setHoverPos({
      x: Math.min(Math.max(12, px), Math.max(12, rect.width - 210)),
      y: Math.min(Math.max(12, py), Math.max(12, rect.height - 140)),
    });
  }

  return (
    <div>
      <div className={styles.mapShell} data-map-theme={mapTheme}>
        {/* Map Control Bar */}
        <div className={styles.mapHeader}>
          <div className={styles.mapHeaderLeft}>
            <span className={styles.mapBadgeTag}>
              Natural Earth 110m · {nodes.length} Anycast PoPs
            </span>
            <span className={styles.mapDivider} aria-hidden="true" />
            {activeNode ? (
              <span className={styles.activePopPill}>
                <span className={styles.liveDot} aria-hidden="true" />
                <span>
                  {activeNode.code} · {activeNode.city}
                </span>
              </span>
            ) : null}
          </div>

          <div className={styles.mapHeaderRight}>
            <div className={styles.themeSwitch} role="group" aria-label="Map surface style">
              <button
                type="button"
                className={styles.themeSwitchBtn}
                data-active={mapTheme === "paper" ? "true" : undefined}
                onClick={() => setMapTheme("paper")}
              >
                Paper Map
              </button>
              <button
                type="button"
                className={styles.themeSwitchBtn}
                data-active={mapTheme === "noc" ? "true" : undefined}
                onClick={() => setMapTheme("noc")}
              >
                NOC Dark
              </button>
            </div>

            <button
              type="button"
              className={styles.cycleBtn}
              data-active={autoCycle ? "true" : undefined}
              onClick={() => setAutoCycle((prev) => !prev)}
            >
              Auto-Cycle: {autoCycle ? "ON" : "OFF"}
            </button>
          </div>
        </div>

        {/* Map Canvas Viewport */}
        <div
          ref={viewportRef}
          className={styles.mapViewport}
          onMouseLeave={() => {
            setHoveredCode(null);
            setHoverPos(null);
          }}
        >
          <svg
            className={styles.mapSvg}
            viewBox={`0 0 ${WORLD_VIEWBOX_WIDTH} ${WORLD_VIEWBOX_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Global Natural Earth anycast map showing twelve CortexGate PoPs and active great-circle peer latencies"
          >
            <path d={WORLD_GRATICULE_PATH} className={styles.graticule} />
            <path d={WORLD_LAND_PATH} className={styles.landMass} />
            <path d={WORLD_COUNTRIES_PATH} className={styles.countryLines} />
          </svg>

          <canvas ref={canvasRef} className={styles.mapCanvas} aria-hidden="true" />

          <svg
            className={styles.mapSvg}
            viewBox={`0 0 ${WORLD_VIEWBOX_WIDTH} ${WORLD_VIEWBOX_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            aria-label="Interactive PoP pins"
          >
            {/* Accessible interactive PoP Pins rendered cleanly above arc glow & radar */}
            <g>
              {nodes.map((node) => {
                const isSelected = node.code === activeNode?.code;
                const isPeer = activePeerSet.has(node.code);
                const [x, y] = node.point;
                const [dx, dy] = node.labelOffset;
                const tagW = 48;
                const tagH = 16;

                return (
                  <g
                    key={node.code}
                    className={styles.popNodeGroup}
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.code} (${node.city}), p99 ${ms(node.p99Ms)}, median TTFT ${ms(node.medianTtftMs)}`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectPop(node.code)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelectPop(node.code);
                      }
                    }}
                    onMouseMove={(event) => handlePinHover(node.code, event.clientX, event.clientY)}
                    onFocus={() => handlePinFocus(node)}
                    onBlur={() => {
                      setHoveredCode(null);
                      setHoverPos(null);
                    }}
                  >
                    <circle cx={x} cy={y} r={16} fill="transparent" />
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 11 : 7.5}
                      className={styles.popHalo}
                      data-active={isSelected ? "true" : undefined}
                      data-peer={isPeer ? "true" : undefined}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 6 : 4.5}
                      className={styles.popOuter}
                      data-active={isSelected ? "true" : undefined}
                      data-peer={isPeer ? "true" : undefined}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 3.2 : 2.3}
                      className={styles.popCore}
                      data-active={isSelected ? "true" : undefined}
                      data-peer={isPeer ? "true" : undefined}
                    />

                    <g transform={`translate(${x + dx}, ${y + dy})`}>
                      <rect
                        x={-tagW / 2}
                        y={-tagH / 2}
                        width={tagW}
                        height={tagH}
                        rx={4.5}
                        className={styles.popTagBg}
                        data-active={isSelected ? "true" : undefined}
                      />
                      <text
                        x={0}
                        y={0}
                        className={styles.popTagText}
                        data-active={isSelected ? "true" : undefined}
                      >
                        {node.code}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Floating Tooltip */}
          {hoveredNode && hoverPos ? (
            <div
              className={styles.mapTooltip}
              style={{ left: hoverPos.x, top: hoverPos.y }}
              role="status"
            >
              <div className={styles.tooltipTop}>
                <span className={styles.tooltipTitle}>
                  {hoveredNode.code} · {hoveredNode.city}
                </span>
                <span className={styles.tooltipOk}>100%</span>
              </div>
              <div className={styles.tooltipGrid}>
                <span>Region</span>
                <span className={styles.tooltipVal}>{hoveredNode.region}</span>
                <span>Edge p99</span>
                <span className={styles.tooltipVal}>{ms(hoveredNode.p99Ms)}</span>
                <span>Median TTFT</span>
                <span className={styles.tooltipVal}>{ms(hoveredNode.medianTtftMs)}</span>
                <span>Pool servers</span>
                <span className={styles.tooltipVal}>
                  {hoveredNode.poolNodes.toLocaleString("en-US")}
                </span>
              </div>
              <div className={styles.tooltipHint}>Click node to lock geodesic peers</div>
            </div>
          ) : null}
        </div>

        {/* 6-Card Telemetry HUD */}
        {activeNode ? (
          <div className={styles.mapHud}>
            <div className={`${styles.hudCard} ${styles.hudCardPrimary}`}>
              <div className={styles.hudLabel}>Selected PoP</div>
              <div className={styles.hudValue}>
                {activeNode.code} · {activeNode.city}
              </div>
              <div className={styles.hudSub}>
                {activeNode.region} · Anycast BGP
              </div>
            </div>

            <div className={styles.hudCard}>
              <div className={styles.hudLabel}>Edge p99</div>
              <div className={styles.hudValue}>{ms(activeNode.p99Ms)}</div>
              <div className={styles.hudSub}>Ingress proxy</div>
            </div>

            <div className={styles.hudCard}>
              <div className={styles.hudLabel}>Median TTFT</div>
              <div className={styles.hudValue}>{ms(activeNode.medianTtftMs)}</div>
              <div className={styles.hudSub}>Upstream answer</div>
            </div>

            <div className={styles.hudCard}>
              <div className={styles.hudLabel}>Pool Nodes</div>
              <div className={styles.hudValue}>{activeNode.poolNodes.toLocaleString("en-US")}</div>
              <div className={styles.hudSub}>Warm capacity</div>
            </div>

            <div className={`${styles.hudCard} ${styles.hudCardPeers}`}>
              <div className={styles.hudLabel}>
                90d SLA {pct(activeNode.uptimePct, 3)} · Active Peer Links (RTT)
              </div>
              <div className={styles.peerPillsRow}>
                {activeNode.peers.map((peer) => (
                  <button
                    key={peer.to}
                    type="button"
                    className={styles.peerLinkBtn}
                    onClick={() => onSelectPop(peer.to)}
                  >
                    <span>→ {peer.to}</span>
                    <span className={styles.peerLinkRtt}>{peer.rtt}ms</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* Bottom 12-PoP Selector Strip */}
        <div className={styles.popStrip} role="group" aria-label="Quick PoP selector">
          {nodes.map((node) => {
            const isSelected = node.code === activeNode?.code;
            return (
              <button
                key={node.code}
                type="button"
                className={styles.popQuickBtn}
                data-active={isSelected ? "true" : undefined}
                onClick={() => onSelectPop(node.code)}
              >
                <span className={styles.popQuickBtnDot} aria-hidden="true" />
                <span className={styles.popQuickBtnCode}>{node.code}</span>
                <span className={styles.popQuickBtnCity}>{node.city}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className={styles.mapCaption}>
        Geodesic great-circle arcs trace measured backbone health probes between primary anycast PoPs;
        switch Paper Map or NOC Dark views above or click any peer pill to inspect routes.
      </p>
    </div>
  );
}
