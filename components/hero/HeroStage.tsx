"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./hero.module.css";

// Type-only references: the binding itself must stay a dynamic import so three.js stays out of the initial bundle.
type HeroEngine = import("./engine").HeroEngine;
type HeroState = import("./engine").HeroState;

const INITIAL_STATE: HeroState = {
  phaseId: 1,
  phaseName: "IGNITION",
  speed: "1.8x",
  segmentsLit: 0,
  active: false,
  playing: true,
  act: "ACT I",
  time: 0,
  duration: 15,
  orbit: false,
  sfx: false,
  reducedMotion: false,
};

const SEGMENT_INDEXES = Array.from({ length: 20 }, (_, index) => index);

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export interface HeroStageProps {
  children?: ReactNode;
}

export function HeroStage({ children }: HeroStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HeroEngine | null>(null);
  const [state, setState] = useState<HeroState>(INITIAL_STATE);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const canvas = document.createElement("canvas");
    canvas.className = styles.canvas;
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);

    let cancelled = false;
    let engine: HeroEngine | null = null;
    let unsubscribe: (() => void) | null = null;

    const removeCanvas = () => {
      if (canvas.parentNode === host) host.removeChild(canvas);
    };

    void (async () => {
      // Static import would pull three.js into the route's initial JS; the split is the point.
      const { createHeroEngine } = await import("./engine").catch(() => {
        removeCanvas();
        setFailed(true);
        return { createHeroEngine: null };
      });
      if (!createHeroEngine || cancelled) return;

      let created: HeroEngine;
      try {
        created = createHeroEngine(canvas, {
          onFailure: () => {
            setFailed(true);
            engine?.dispose();
            engineRef.current = null;
          },
        });
      } catch {
        removeCanvas();
        setFailed(true);
        return;
      }

      if (cancelled) {
        created.dispose();
        return;
      }

      engine = created;
      engineRef.current = created;
      unsubscribe = created.onState(setState);
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
      engine?.dispose();
      engineRef.current = null;
      removeCanvas();
    };
  }, []);

  useEffect(() => {
    const onWarp = () => engineRef.current?.warp();
    window.addEventListener("cg:warp", onWarp);
    return () => window.removeEventListener("cg:warp", onWarp);
  }, []);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPaused(state.playing);
  }, [state.playing]);

  const toggleOrbit = useCallback(() => {
    engineRef.current?.setOrbit(!state.orbit);
  }, [state.orbit]);

  const toggleSfx = useCallback(() => {
    engineRef.current?.setSfx(!state.sfx);
  }, [state.sfx]);

  const reset = useCallback(() => {
    engineRef.current?.reset();
  }, []);

  const reduced = state.reducedMotion;
  const clock = formatClock(state.time);
  const progress = Math.min(100, Math.max(0, (state.time / state.duration) * 100));

  return (
    <section className={styles.hero} aria-label="CortexGate gateway visualization">
      {failed ? null : (
        <div
          ref={hostRef}
          className={styles.canvasHost}
          data-orbit={state.orbit ? "true" : "false"}
          aria-hidden="true"
        />
      )}

      {failed ? (
        <div className={styles.fallback} aria-hidden="true">
          <svg className={styles.fallbackMark} viewBox="-1.6 -1.7 3.2 3.4" role="presentation">
            <g fill="currentColor">
              <path d="M0 -1.55 L1.38 -0.78 L1.38 0.58 L0.92 0.84 L0.92 -0.36 L0 -0.88 L-0.92 -0.36 L-0.92 0.84 L-1.38 0.58 L-1.38 -0.78 Z" />
              <path d="M0 -0.60 L0.68 -0.22 L0.68 0.22 L0 -0.16 L-0.68 0.22 L-0.68 -0.22 Z" />
              <path d="M0 0.05 L0.58 0.34 L0 0.63 L-0.58 0.34 Z" />
              <path d="M-0.72 0.64 L-0.52 0.53 L0 0.80 L0.52 0.53 L0.72 0.64 L0 1.03 Z" />
              <path d="M-0.82 1.00 L-0.62 0.89 L0 1.20 L0.62 0.89 L0.82 1.00 L0 1.43 Z" />
            </g>
          </svg>
        </div>
      ) : null}

      <div className={styles.scrim} aria-hidden="true" />

      {failed ? null : (
        <>
          <div
            className={styles.hud}
            data-active={state.active ? "true" : "false"}
          >
            <span className={styles.phaseCount}>
              PHASE {String(state.phaseId).padStart(2, "0")}/20
            </span>
            <span className={styles.phaseName}>{state.phaseName}</span>
            <span className={styles.metric}>
              {reduced ? (
                <span className={styles.metricValue}>MOTION PAUSED</span>
              ) : (
                <>
                  <span className={styles.metricLabel}>SPEED</span>
                  <span className={styles.metricValue}>{state.speed}</span>
                </>
              )}
            </span>
            <div
              className={styles.segments}
              role="progressbar"
              aria-label="Warp phase progress"
              aria-valuemin={1}
              aria-valuemax={20}
              aria-valuenow={state.phaseId}
              aria-valuetext={`Phase ${state.phaseId} of 20, ${state.phaseName}`}
            >
              {SEGMENT_INDEXES.map((index) => (
                <span
                  key={index}
                  className={styles.segment}
                  data-lit={index < state.segmentsLit ? "true" : "false"}
                  data-current={index === state.segmentsLit ? "true" : "false"}
                />
              ))}
            </div>
            {reduced ? null : (
              <button type="button" className={styles.hudButton} onClick={reset}>
                Reset
              </button>
            )}
            <span className={styles.srOnly} aria-live="polite" aria-atomic="true">
              {`Phase ${state.phaseId} of 20, ${state.phaseName}`}
            </span>
          </div>

          <div className={styles.cinema} role="group" aria-label="3D viewport controls">
            {reduced ? null : (
              <button
                type="button"
                className={styles.cinemaButton}
                onClick={togglePause}
                aria-label={state.playing ? "Pause animation" : "Play animation"}
              >
                {state.playing ? "Pause" : "Play"}
              </button>
            )}
            <span className={styles.cinemaDivider} aria-hidden="true" />
            <div className={styles.act}>
              <div className={styles.actMeta}>
                <span>{state.act}</span>
                <span className={styles.actTime}>{clock}</span>
              </div>
              <div className={styles.actTrack} aria-hidden="true">
                <div className={styles.actFill} style={{ width: `${progress}%` }} />
              </div>
            </div>
            <span className={styles.cinemaDivider} aria-hidden="true" />
            <button
              type="button"
              className={styles.cinemaButton}
              onClick={toggleOrbit}
              aria-pressed={state.orbit}
              aria-label="Orbit camera"
            >
              Orbit
            </button>
            <button
              type="button"
              className={styles.cinemaButton}
              onClick={toggleSfx}
              aria-pressed={state.sfx}
            >
              SFX
            </button>
            {reduced ? null : (
              <button
                type="button"
                className={styles.cinemaButton}
                onClick={reset}
                aria-label="Replay sequence"
              >
                Replay
              </button>
            )}
          </div>
        </>
      )}

      <div className={styles.content}>
        <div className={styles.contentInner}>{children}</div>
      </div>
    </section>
  );
}

export default HeroStage;
