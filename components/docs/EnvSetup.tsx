"use client";

import { useState } from "react";
import Tabs from "@/components/ui/Tabs";
import CopyButton from "@/components/ui/CopyButton";
import styles from "@/app/docs/docs.module.css";

const CLIENTS = [
  { id: "cc", label: "Claude Code" },
  { id: "cursor", label: "Cursor" },
  { id: "cline", label: "Cline" },
];

const ENV: Record<string, { file: string; lines: string[]; note: string }> = {
  cc: {
    file: "shell profile",
    lines: [
      'export ANTHROPIC_BASE_URL="https://api.cortexgate.ai"',
      'export ANTHROPIC_AUTH_TOKEN="sk-cg-your-key"',
    ],
    note: "Set both before you start a session. Claude Code reads the token from the environment and never writes it to disk.",
  },
  cursor: {
    file: "shell profile",
    lines: [
      'export ANTHROPIC_BASE_URL="https://api.cortexgate.ai"',
      'export ANTHROPIC_AUTH_TOKEN="sk-cg-your-key"',
    ],
    note: "Cursor inherits the shell that launched it. Restart the editor after the export so the variables are picked up.",
  },
  cline: {
    file: "shell profile",
    lines: [
      'export ANTHROPIC_BASE_URL="https://api.cortexgate.ai"',
      'export ANTHROPIC_AUTH_TOKEN="sk-cg-your-key"',
    ],
    note: "Cline runs as an extension inside VS Code. Launch the editor from a terminal that already has the two variables set.",
  },
};

export default function EnvSetup() {
  const [client, setClient] = useState("cc");

  return (
    <div className={styles.envCard}>
      <div className={styles.envHead}>
        <span className="eyebrow">One line of setup</span>
        <Tabs
          items={CLIENTS}
          value={client}
          onChange={setClient}
          ariaLabel="Coding agent"
          size="sm"
        />
      </div>

      {CLIENTS.map((item) => {
        const entry = ENV[item.id];
        if (!entry) return null;
        return (
          <div
            key={item.id}
            role="tabpanel"
            id={`panel-${item.id}`}
            aria-labelledby={`tab-${item.id}`}
            hidden={client !== item.id}
          >
            <div className={styles.envRows}>
              {entry.lines.map((line) => (
                <div className={styles.envRow} key={line}>
                  <code className="mono">{line}</code>
                  <CopyButton value={line} label="Copy" variant="ghost" />
                </div>
              ))}
            </div>
            <p className={styles.envNote}>{entry.note}</p>
          </div>
        );
      })}

      <p className={styles.envFoot}>
        Both variables point at the same host. The gateway routes on the model id, so a Cline
        request and a Claude Code request share one key, one cap, and one ledger line.
      </p>
      <span className="cg-visually-hidden" role="status" aria-live="polite">
        {`${client} environment shown`}
      </span>
    </div>
  );
}
