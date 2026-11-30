"use client";

import { useEffect, useRef } from "react";

/**
 * White silk contour waves and cursor-reactive foil sheen rendered on
 * .hero-atmosphere, .silk-aurora-card, and .page-header-aura containers.
 */
export function SilkCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cvs = canvasRef.current;
    const host = cvs?.parentElement;
    if (!cvs || !host) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let mx = -1;
    let my = -1;
    let smx = 0.5;
    let smy = 0.5;
    let raf = 0;
    let visible = true;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;

    const resize = () => {
      const r = host.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      w = r.width;
      h = r.height;
      const d = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = Math.floor(w * d);
      cvs.height = Math.floor(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    resize();

    const ro = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
    ro?.observe(host);
    window.addEventListener("resize", resize);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 },
    );
    io.observe(host);

    const onMove = (e: MouseEvent) => {
      const r = host.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      mx = (e.clientX - r.left) / r.width;
      my = (e.clientY - r.top) / r.height;
    };
    const onLeave = () => {
      mx = -1;
      my = -1;
    };
    host.addEventListener("mousemove", onMove);
    host.addEventListener("mouseleave", onLeave);

    const drawFrame = (t: number) => {
      if (w <= 10 || h <= 10) return;
      const isDark = document.documentElement.getAttribute("data-scheme") === "dark";
      ctx.clearRect(0, 0, w, h);

      const time = reduced ? 1.2 : t * 0.0014;
      const targetX = mx >= 0 ? mx : 0.5 + Math.cos(time * 0.7) * 0.35;
      const targetY = my >= 0 ? my : 0.5 + Math.sin(time * 0.6) * 0.3;
      smx += (targetX - smx) * (reduced ? 1 : 0.07);
      smy += (targetY - smy) * (reduced ? 1 : 0.07);

      const baseLineAlpha = isDark ? 0.12 : 0.58;
      const lineStep = isDark ? 0.015 : 0.05;

      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        const by = h * (0.18 + i * 0.16);
        for (let x = -10; x <= w + 10; x += 14) {
          const y =
            by + Math.sin(x * 0.012 - time * (1.05 + i * 0.12) + i) * (11 + i * 2);
          if (x === -10) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(255,255,255,${Math.max(0.04, baseLineAlpha - i * lineStep).toFixed(2)})`;
        ctx.lineWidth = i % 2 === 0 ? 1.8 : 1.1;
        ctx.stroke();
      }

      const foil = ctx.createRadialGradient(
        w * smx,
        h * smy,
        0,
        w * smx,
        h * smy,
        Math.max(w, h) * 0.42,
      );
      foil.addColorStop(0, isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.62)");
      foil.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = foil;
      ctx.fillRect(0, 0, w, h);
    };

    const tick = (t: number) => {
      if (visible && host.offsetParent !== null) {
        drawFrame(t);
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
      window.removeEventListener("resize", resize);
      host.removeEventListener("mousemove", onMove);
      host.removeEventListener("mouseleave", onLeave);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className ? `silk-bg-canvas ${className}` : "silk-bg-canvas"}
    />
  );
}

export default SilkCanvas;
