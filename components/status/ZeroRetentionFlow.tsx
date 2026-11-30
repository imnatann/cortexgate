"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { PIPELINE_STAGES } from "@/lib/statusMetadata";
import pageStyles from "@/app/status/status.module.css";
import styles from "./ZeroRetentionFlow.module.css";

type RamMode = "zero" | "active" | "wipe";

const ACTIVE_HEX_FRAMES = [
  "4A 9C E1 7F 2D B0 88 3C 51 A6 0F D4 6B E9 12 7A C3 4E 8D F2 19 60 A4 3B 77 E5 2C 90 1D 8F B2 6E".split(" "),
  "7B 1E 94 C2 A8 3D F0 55 82 6C 19 E4 47 D0 2B 9A 63 8F 0C B1 5E A7 34 D8 91 2F 76 4B C0 5D 83 E6".split(" "),
  "9D 42 A1 6E 3B F7 18 C5 70 2A E9 54 81 0D 6F B3 4C 96 28 E2 17 D9 64 A5 30 8C 5F 72 EB 14 9E 48".split(" "),
];

const ZERO_CELLS = Array.from({ length: 32 }, () => "00");

export default function ZeroRetentionFlow() {
  const { pushToast } = useToast();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [ramMode, setRamMode] = useState<RamMode>("zero");
  const [hexCells, setHexCells] = useState<string[]>(ZERO_CELLS);
  const [simRunning, setSimRunning] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  function runSimulation() {
    if (simRunning) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setSimRunning(true);
    setSelectedIdx(0);
    setRamMode("active");
    setHexCells(ACTIVE_HEX_FRAMES[0]);

    timersRef.current.push(
      window.setTimeout(() => {
        setSelectedIdx(1);
        setRamMode("active");
        setHexCells(ACTIVE_HEX_FRAMES[1]);
      }, 650),
      window.setTimeout(() => {
        setSelectedIdx(2);
        setRamMode("active");
        setHexCells(ACTIVE_HEX_FRAMES[2]);
      }, 1350),
      window.setTimeout(() => {
        setSelectedIdx(3);
        setRamMode("wipe");
        setHexCells(ZERO_CELLS);
      }, 2050),
      window.setTimeout(() => {
        setRamMode("zero");
        setHexCells(ZERO_CELLS);
        setSimRunning(false);
        pushToast("Zero-retention cycle verified: 0 bytes retained", "success");
      }, 2750),
    );
  }

  const activeStage = PIPELINE_STAGES[selectedIdx] ?? PIPELINE_STAGES[0];
  const progressPct = Math.round(((selectedIdx + 1) / PIPELINE_STAGES.length) * 100);

  const ramPillLabel =
    ramMode === "active"
      ? "STREAMING IN RAM"
      : ramMode === "wipe"
        ? "SCRUBBING 0x00"
        : "0x00 ZEROED";

  const ramLogText =
    ramMode === "active"
      ? "Active SSE stream · mlock() pinned, 0 disk writes"
      : ramMode === "wipe"
        ? "Stream closed · overwriting volatile pages with 0x00…"
        : "Idle · mlock() buffer clean (0 bytes retained)";

  return (
    <div className={pageStyles.securityFrame}>
      <div className={pageStyles.securityTopBar}>
        <div>
          <h3 className={pageStyles.securityHeading}>Stateless volatile memory pipeline</h3>
          <p className={pageStyles.securitySub}>
            Click any stage to inspect cryptographic invariants or run a live zero-wipe simulation.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-solid"
          onClick={runSimulation}
          disabled={simRunning}
        >
          <span>{simRunning ? "Simulating TLS → RAM → Wipe…" : "Simulate Zero-Retention Request"}</span>
        </button>
      </div>

      <div className={styles.wrapper}>
        <div className={styles.stageTrack}>
          <div className={styles.connectorTrack} aria-hidden="true">
            <div className={styles.connectorFill} style={{ width: `${progressPct}%` }} />
          </div>

          <div className={styles.stagesGrid} role="tablist" aria-label="Volatile memory stages">
            {PIPELINE_STAGES.map((stage, idx) => {
              const isActive = idx === selectedIdx;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={styles.stageCard}
                  data-active={isActive ? "true" : undefined}
                  onClick={() => setSelectedIdx(idx)}
                >
                  <div className={styles.stageCardHead}>
                    <span className={styles.stageNumBox}>{stage.num}</span>
                    <span className={styles.stageTag}>{stage.tag}</span>
                  </div>
                  <div className={styles.stageName}>{stage.name}</div>
                  <div className={styles.stageShort}>{stage.short}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.detailAndRamGrid}>
          <div className={styles.detailBox} role="tabpanel" aria-label={activeStage.title}>
            <div>
              <div className={styles.detailTopRow}>
                <span className={styles.detailEyebrow}>
                  Stage {activeStage.num} Deep Dive
                </span>
                <span className={styles.detailInvariantBadge}>0 bytes on disk</span>
              </div>
              <h4 className={styles.detailTitle} style={{ marginTop: 8 }}>
                {activeStage.title}
              </h4>
              <p className={styles.detailDesc} style={{ marginTop: 6 }}>
                {activeStage.desc}
              </p>
            </div>
            <div className={styles.detailInvariant}>Invariant: {activeStage.invariant}</div>
          </div>

          <div className={styles.ramBox} aria-label="Volatile RAM buffer inspection">
            <div className={styles.ramHead}>
              <span className={styles.ramLabel}>Volatile RAM Slot 0x7FF9A4</span>
              <span className={styles.ramStatusPill} data-mode={ramMode}>
                {ramPillLabel}
              </span>
            </div>

            <div className={styles.ramHexGrid} aria-hidden="true">
              {hexCells.map((byte, i) => (
                <span key={i} className={styles.ramHexCell} data-mode={ramMode}>
                  {byte}
                </span>
              ))}
            </div>

            <div className={styles.ramLogLine} aria-live="polite">
              {ramLogText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
