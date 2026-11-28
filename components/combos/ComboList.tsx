"use client";

import CopyButton from "@/components/ui/CopyButton";
import type { Model } from "@/lib/data";
import { classNames, compactTokens, pct } from "@/lib/format";
import type { ChainStep } from "@/components/combos/ChainEditor";
import type { PolicyState } from "@/lib/combos/policy";
import styles from "@/app/combos/combos.module.css";

export interface LibraryCombo {
  id: string;
  slug: string;
  name: string;
  status: "active" | "paused";
  description: string;
  volumePerWeek: number;
  avgDiscountPct: number;
  steps: ChainStep[];
  policy: PolicyState;
}

interface ComboListProps {
  combos: LibraryCombo[];
  modelById: Record<string, Model>;
  selectedId: string;
  onSelect: (id: string) => void;
}

export default function ComboList({ combos, modelById, selectedId, onSelect }: ComboListProps) {
  return (
    <section className={styles.listCard} aria-label="Saved combos">
      <div className={styles.listHead}>
        <h2 className={styles.listTitle}>Saved combos</h2>
        <span className={styles.listCount} aria-label={`${combos.length} combos`}>
          {combos.length}
        </span>
      </div>
      <p className={styles.listNote}>Select a combo to edit its chain and policy.</p>

      <ul className={styles.comboList}>
        {combos.map((combo) => {
          const selected = combo.id === selectedId;
          const names = combo.steps.map((step) => modelById[step.modelId]?.name ?? step.modelId);
          return (
            <li className={styles.comboItem} key={combo.id}>
              <button
                type="button"
                className={styles.comboSelect}
                aria-pressed={selected}
                onClick={() => onSelect(combo.id)}
              >
                <span className={styles.comboTop}>
                  <span className={styles.comboAlias}>{combo.slug}</span>
                </span>
                <span className={styles.comboMeta}>
                  <span
                    className={classNames("badge", styles.statusBadge)}
                    data-status={combo.status}
                  >
                    <span className={classNames("dot", styles.statusDot)} aria-hidden="true" />
                    {combo.status === "active" ? "Active" : "Paused"}
                  </span>
                  <span className={styles.comboName}>{combo.name}</span>
                </span>
                <span className={styles.comboStats}>
                  <span>{combo.steps.length}-step chain</span>
                  <span>-{pct(combo.avgDiscountPct, 1)} avg</span>
                  <span>{compactTokens(combo.volumePerWeek)} tok/wk</span>
                </span>
                <span className={styles.miniChain}>
                  <span className="cg-visually-hidden">Fallback order: </span>
                  {names.map((name, index) => (
                    <span className={styles.miniItem} key={`${combo.id}-${index}`}>
                      <span className={styles.miniTag}>{name}</span>
                    </span>
                  ))}
                </span>
              </button>
              <CopyButton
                className={styles.copyAlias}
                value={combo.slug}
                label="Copy alias"
                variant="ghost"
              />
            </li>
          );
        })}
      </ul>

      <p className={styles.listFoot}>
        Aliases resolve server-side. Changing a chain never touches client code.
      </p>
    </section>
  );
}
