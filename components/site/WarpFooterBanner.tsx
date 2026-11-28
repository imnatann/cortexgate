"use client";

import { useEffect, useRef } from "react";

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
      [253, 224, 71],
    ];

    let w = 0, h = 0, cxT = 0.5, cyT = 0.5, cxC = 0.5, cyC = 0.5;
    let boost = 1, boostT = 1, phase = 0, visible = true, raf = 0;

    const mk = (rz: boolean, tier: number) => {
      const a = Math.random() * Math.PI * 2;
      const rMin = tier === 0 ? 0.14 : tier === 1 ? 0.05 : 0.03;
      const rSpan = tier === 0 ? 0.95 : tier === 1 ? 1.1 : 1.25;
      const r = rMin + Math.pow(Math.random(), 0.7) * rSpan;
      const z = rz ? 0.08 + Math.random() * 1.92 : 1.55 + Math.random() * 0.45;
      return {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r * 0.54,
        z,
        tier,
        sp: (tier === 0 ? 0.016 : tier === 1 ? 0.014 : 0.022) + Math.random() * 0.018,
        wd: tier === 0 ? 2.2 + Math.random() * 3.2 : tier === 1 ? 0.9 + Math.random() * 1.6 : 0.5 + Math.random() * 0.9,
        col: pal[Math.floor(Math.random() * pal.length)],
      };
    };

    const streaks = [
      ...Array.from({ length: 110 }, () => mk(true, 0)),
      ...Array.from({ length: 340 }, () => mk(true, 1)),
      ...Array.from({ length: 170 }, () => mk(true, 2)),
    ];

    const resize = () => {
      const r = banner.getBoundingClientRect();
      w = Math.max(300, r.width);
      h = Math.max(240, r.height);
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
      if (boostT < 1.55) boostT = 1.5;
    };
    const onLeave = () => { cxT = 0.5; cyT = 0.5; boostT = 1; if (copy) copy.style.transform = "scale(1)"; };
    const onDown = () => { boostT = 3.1; if (copy) copy.style.transform = "scale(1.045)"; };
    const onUp = () => { if (boostT > 2) { boostT = 1.35; if (copy) copy.style.transform = "scale(1)"; } };

    banner.addEventListener("mousemove", onMove);
    banner.addEventListener("mouseleave", onLeave);
    banner.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);

    const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { threshold: 0.02 });
    io.observe(banner);

    const drawFrame = () => {
      phase += 0.012;
      cxC += (cxT - cxC) * 0.06;
      cyC += (cyT - cyC) * 0.06;
      boost += (boostT - boost) * 0.07;
      const cx = w * cxC, cy = h * cyC, f = Math.max(w, h) * 0.62;

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = boost > 2 ? "rgba(4, 6, 12, 0.12)" : "rgba(4, 6, 12, 0.17)";
      ctx.fillRect(0, 0, w, h);

      const coreR = (95 + Math.sin(phase * 2) * 14) * (0.95 + boost * 0.12);
      const neb = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.6);
      neb.addColorStop(0, "rgba(255, 245, 220, 0.52)");
      neb.addColorStop(0.22, "rgba(249, 158, 68, 0.24)");
      neb.addColorStop(0.55, "rgba(56, 189, 248, 0.13)");
      neb.addColorStop(1, "rgba(4, 6, 12, 0)");
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < streaks.length; i++) {
        const s = streaks[i];
        const tailLen = s.sp * boost * (s.tier === 0 ? 8.5 : s.tier === 1 ? 5.2 : 2.8);
        const pz = s.z + tailLen;
        s.z -= s.sp * boost;
        if (s.z <= 0.04) { streaks[i] = mk(false, s.tier); continue; }
        const sx = cx + (s.x / s.z) * f, sy = cy + (s.y / s.z) * f;
        const px = cx + (s.x / pz) * f, py = cy + (s.y / pz) * f;
        if ((sx < -120 || sx > w + 120 || sy < -120 || sy > h + 120) && (px < -120 || px > w + 120 || py < -120 || py > h + 120)) {
          streaks[i] = mk(false, s.tier);
          continue;
        }
        const depth = Math.min(1, Math.max(0.06, (1.92 - s.z) * 0.68));
        const alphaMult = s.tier === 0 ? 0.36 : s.tier === 1 ? 0.78 : 0.92;
        const [r, g, b] = s.col;
        const gr = ctx.createLinearGradient(px, py, sx, sy);
        gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
        gr.addColorStop(0.45, `rgba(${r},${g},${b},${(depth * alphaMult * 0.7).toFixed(3)})`);
        gr.addColorStop(1, `rgba(255,255,255,${(depth * alphaMult).toFixed(3)})`);
        ctx.beginPath();
        ctx.strokeStyle = gr;
        ctx.lineWidth = s.wd * Math.min(3.0, 1.15 / (s.z + 0.22));
        ctx.lineCap = "round";
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
    };

    for (let k = 0; k < 22; k++) drawFrame();
    const loop = () => { if (visible) drawFrame(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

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
    <div style={{ marginTop: "40px" }}>
      <div
        aria-hidden="true"
        style={{
          height: "48px",
          background:
            "radial-gradient(ellipse 40% 100% at 25% 100%, rgba(240,156,120,0.45), transparent 70%), radial-gradient(ellipse 40% 100% at 75% 100%, rgba(154,184,236,0.45), transparent 70%)",
          backgroundImage: "radial-gradient(rgba(255,255,255,0.75) 1.5px, transparent 1.5px)",
          backgroundSize: "5px 5px",
        }}
      />
      <div
        ref={bannerRef}
        style={{
          position: "relative",
          height: "290px",
          width: "100%",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          background: "#04060C",
          userSelect: "none",
          cursor: "crosshair",
        }}
      >
        <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
        <div
          ref={copyRef}
          style={{ position: "relative", zIndex: 2, pointerEvents: "none", padding: "0 16px", transition: "transform 280ms ease" }}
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
              color: "rgba(255,255,255,0.92)",
              background: "rgba(0,0,0,0.55)",
              border: "1px solid rgba(255,255,255,0.22)",
              borderRadius: "6px",
              marginBottom: "14px",
              fontFamily: "var(--font-mono), ui-monospace, monospace",
            }}
          >
            ● CORTEXGATE
          </span>
          <h2
            style={{
              margin: 0,
              fontSize: "clamp(24px, 4vw, 44px)",
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
              textShadow: "0 4px 24px rgba(0,0,0,0.85)",
            }}
          >
            One Gateway. Every Frontier Model.
          </h2>
          <p
            style={{
              marginTop: "10px",
              fontSize: "10px",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "rgba(255,255,255,0.48)",
              fontFamily: "var(--font-mono), ui-monospace, monospace",
            }}
          >
            Move cursor to steer · Hold to boost warp
          </p>
        </div>
      </div>
    </div>
  );
}
