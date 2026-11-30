"use client";

import { useEffect, useRef } from "react";

/**
 * 620-Beam 3D Hyperdrive Warp Tunnel banner at the bottom of the Home landing page.
 * Interactive cursor steering + click-and-hold warp boost, matching the Aurora Paper blueprint.
 */
export function WarpFooterBanner() {
  const bannerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const banner = bannerRef.current;
    const cvs = canvasRef.current;
    const copy = copyRef.current;
    if (!banner || !cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    const pal = [
      [251, 191, 36],
      [249, 115, 22],
      [56, 189, 248],
      [59, 130, 246],
      [255, 247, 237],
      [147, 197, 253],
    ];

    let w = 0;
    let h = 0;
    let cxT = 0.5;
    let cyT = 0.5;
    let cxC = 0.5;
    let cyC = 0.5;
    let boost = 1;
    let boostT = 1;
    let visible = true;
    let raf = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const mk = (rz: boolean, tier: number) => {
      const a = Math.random() * Math.PI * 2;
      const r = (tier === 0 ? 0.14 : 0.04) + Math.pow(Math.random(), 0.7) * 1.1;
      const z = rz ? 0.08 + Math.random() * 1.92 : 1.55 + Math.random() * 0.45;
      return {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r * 0.54,
        z,
        tier,
        sp: 0.015 + Math.random() * 0.018,
        wd: tier === 0 ? 2.5 : 1.2,
        col: pal[Math.floor(Math.random() * pal.length)],
      };
    };

    const st = [
      ...Array.from({ length: 110 }, () => mk(true, 0)),
      ...Array.from({ length: 420 }, () => mk(true, 1)),
    ];

    const resize = () => {
      const r = banner.getBoundingClientRect();
      if (r.width < 10) return;
      w = r.width;
      h = r.height;
      const d = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = Math.floor(w * d);
      cvs.height = Math.floor(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.fillStyle = "#04060C";
      ctx.fillRect(0, 0, w, h);
    };
    resize();
    window.addEventListener("resize", resize);

    const onMove = (e: MouseEvent) => {
      const r = banner.getBoundingClientRect();
      cxT = 0.5 + ((e.clientX - r.left) / r.width - 0.5) * 0.26;
      cyT = 0.5 + ((e.clientY - r.top) / r.height - 0.5) * 0.26;
      if (boostT < 1.5) boostT = 1.5;
    };
    const onLeave = () => {
      cxT = 0.5;
      cyT = 0.5;
      boostT = 1;
      if (copy) copy.style.transform = "scale(1)";
    };
    const onDown = () => {
      boostT = 3.1;
      if (copy) copy.style.transform = "scale(1.045)";
    };
    const onUp = () => {
      if (boostT > 2) {
        boostT = 1.3;
        if (copy) copy.style.transform = "scale(1)";
      }
    };

    banner.addEventListener("mousemove", onMove);
    banner.addEventListener("mouseleave", onLeave);
    banner.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);

    const io = new IntersectionObserver(
      (e) => {
        visible = e[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    io.observe(banner);

    const drawFrame = () => {
      if (w <= 10) return;
      cxC += (cxT - cxC) * 0.06;
      cyC += (cyT - cyC) * 0.06;
      boost += (boostT - boost) * 0.07;
      const cx = w * cxC;
      const cy = h * cyC;
      const f = Math.max(w, h) * 0.62;

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = boost > 2 ? "rgba(4,6,12,0.12)" : "rgba(4,6,12,0.18)";
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < st.length; i++) {
        const s = st[i];
        const pz = s.z + s.sp * boost * (s.tier === 0 ? 8 : 4.8);
        if (!reduced) s.z -= s.sp * boost;
        if (s.z <= 0.04) {
          st[i] = mk(false, s.tier);
          continue;
        }
        const sx = cx + (s.x / s.z) * f;
        const sy = cy + (s.y / s.z) * f;
        const px = cx + (s.x / pz) * f;
        const py = cy + (s.y / pz) * f;
        const a = Math.min(1, Math.max(0.06, (1.9 - s.z) * 0.7));
        const [r, g, b] = s.col;
        const gr = ctx.createLinearGradient(px, py, sx, sy);
        gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
        gr.addColorStop(0.5, `rgba(${r},${g},${b},${(a * 0.7).toFixed(2)})`);
        gr.addColorStop(1, `rgba(255,255,255,${a.toFixed(2)})`);
        ctx.beginPath();
        ctx.strokeStyle = gr;
        ctx.lineWidth = s.wd * Math.min(2.8, 1.15 / (s.z + 0.22));
        ctx.lineCap = "round";
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
    };

    for (let k = 0; k < 18; k++) drawFrame();
    const loop = () => {
      if (visible) drawFrame();
      if (!reduced) raf = requestAnimationFrame(loop);
    };
    if (!reduced) raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", resize);
      banner.removeEventListener("mousemove", onMove);
      banner.removeEventListener("mouseleave", onLeave);
      banner.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  return (
    <div
      ref={bannerRef}
      style={{
        position: "relative",
        height: "288px",
        width: "100%",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "0 16px",
        background: "#04060C",
        userSelect: "none",
        cursor: "crosshair",
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
      />
      <div
        ref={copyRef}
        style={{
          position: "relative",
          zIndex: 2,
          pointerEvents: "none",
          transition: "transform 280ms ease",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "4px 12px",
            fontSize: "10px",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "rgba(255,255,255,0.9)",
            background: "rgba(0,0,0,0.55)",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: "6px",
            marginBottom: "12px",
            fontFamily: "var(--font-code)",
          }}
        >
          ● CORTEXGATE
        </span>
        <h2
          style={{
            margin: 0,
            fontSize: "clamp(24px, 4vw, 38px)",
            fontWeight: 700,
            letterSpacing: "-0.03em",
            color: "#FFFFFF",
          }}
        >
          One Gateway. Every Frontier Model.
        </h2>
        <p
          style={{
            marginTop: "8px",
            fontSize: "10px",
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "rgba(255,255,255,0.45)",
            fontFamily: "var(--font-code)",
          }}
        >
          Move cursor to steer · Hold to boost warp
        </p>
      </div>
    </div>
  );
}
