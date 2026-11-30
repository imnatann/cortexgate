"use client";

import CopyButton from "@/components/ui/CopyButton";
import { LockIcon } from "@/components/ui/icons";
import type { Model, UserRole } from "@/lib/data";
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
  isSystem?: boolean;
  steps: ChainStep[];
  policy: PolicyState;
}

interface ComboListProps {
  combos: LibraryCombo[];
  modelById: Record<string, Model>;
  selectedId: string;
  userRole?: UserRole | null;
  onSelect: (id: string) => void;
}

export default function ComboList({
  combos,
  modelById,
  selectedId,
  userRole,
  onSelect,
}: ComboListProps) {
  return (
    <section className={`cg-card ${styles.listCard}`} aria-label="Saved combos">
      <div className={styles.listBarHead}>
        <div className={styles.listHead}>
          <h2 className={styles.listTitle}>Saved combos</h2>
          <span className={styles.listCount} aria-label={`${combos.length} combos`}>
            {combos.length}
          </span>
          <span className={styles.listNote}>Select a combo to edit its routing chain and policy.</span>
        </div>
        <span className={styles.listFootInline}>
          Aliases resolve server-side without changing client code.
        </span>
      </div>

      <ul className={styles.comboList}>
        {combos.map((combo) => {
          const selected = combo.id === selectedId;
          const names = combo.steps.map((step) => modelById[step.modelId]?.name ?? step.modelId);
          const locked = Boolean(combo.isSystem) && userRole !== "admin";
          return (
            <li className={styles.comboItem} key={combo.id} data-selected={selected ? "true" : "false"}>
              <button
                type="button"
                className={styles.comboSelect}
                aria-pressed={selected}
                onClick={() => onSelect(combo.id)}
              >
                <span className={styles.comboTopRow}>
                  <span className={styles.comboNameTitle}>{combo.name}</span>
                  <span className={styles.comboBadges}>
                    {combo.isSystem ? (
                      <span
                        className={styles.systemBadge}
                        data-locked={locked ? "true" : "false"}
                        title={
                          locked
                            ? "System combo (read-only). Clone with + New combo to customize."
                            : "System-wide shared combo"
                        }
                      >
                        <LockIcon size={10} />
                        {locked ? "System · Read-only" : "System"}
                      </span>
                    ) : null}
                    <span
                      className={classNames("badge", styles.statusBadge)}
                      data-status={combo.status}
                    >
                      <span className={classNames("dot", styles.statusDot)} aria-hidden="true" />
                      {combo.status === "active" ? "Active" : "Paused"}
                    </span>
                  </span>
                </span>
                <span className={styles.comboAlias}>{combo.slug}</span>
                <span className={styles.comboStats}>
                  <span className={styles.comboSaveTag}>-{pct(combo.avgDiscountPct, 1)}</span>
                  <span>{combo.steps.length} steps</span>
                  <span>{compactTokens(combo.volumePerWeek)}/wk</span>
                </span>
                <span className={styles.miniChain}>
                  <span className="cg-visually-hidden">Fallback order: </span>
                  {names.slice(0, 3).map((name, index) => (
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
    </section>
  );
}
