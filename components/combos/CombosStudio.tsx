"use client";

import {
  Fragment,
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import ConsoleShell, { type ConsoleShellUser } from "@/components/console/ConsoleShell";
import type { EdgeBadge } from "@/lib/db/queries";
import Modal from "@/components/ui/Modal";
import SelectMenu from "@/components/ui/SelectMenu";
import ComboList, { type LibraryCombo } from "@/components/combos/ComboList";
import ChainEditor, {
  blendRates,
  roleLabel,
  type ChainStep,
  type EditorNotice,
} from "@/components/combos/ChainEditor";
import { saveCombo } from "@/app/combos/actions";
import PacketFlowSim, { type FaultMode } from "@/components/combos/PacketFlowSim";
import PolicyGrid, { DropInUsageCard } from "@/components/combos/PolicyGrid";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import {
  DEFAULT_POLICY,
  hedgeError,
  policyFromCombo,
  priceError,
  type PolicyState,
} from "@/lib/combos/policy";
import type { Combo, Model } from "@/lib/data";
import { ms } from "@/lib/format";
import styles from "@/app/combos/combos.module.css";

function toLibrary(combo: Combo): LibraryCombo {
  return {
    id: combo.id,
    slug: combo.slug,
    name: combo.name,
    status: combo.status,
    description: combo.description,
    volumePerWeek: combo.volumePerWeek,
    avgDiscountPct: combo.avgDiscountPct,
    isSystem: Boolean(combo.isSystem),
    steps: combo.steps.map((step, index) => ({
      uid: `${combo.id}-${index}`,
      modelId: step.modelId,
      cache: step.cache,
      trigger: step.trigger,
    })),
    policy: policyFromCombo(combo),
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export default function CombosStudio({
  combos,
  models,
  balance,
  edgeBadge,
  user,
  openTicketsCount,
}: {
  combos: Combo[];
  models: Model[];
  balance: number;
  edgeBadge: EdgeBadge;
  user?: ConsoleShellUser | null;
  openTicketsCount?: number;
}) {
  const initialLibrary = useMemo(() => combos.map(toLibrary), [combos]);
  const modelById = useMemo(
    () => Object.fromEntries(models.map((model) => [model.id, model])),
    [models],
  );
  const [library, setLibrary] = useState<LibraryCombo[]>(initialLibrary);
  const [selectedId, setSelectedId] = useState(initialLibrary[0]?.id ?? "");
  const [chain, setChain] = useState<ChainStep[]>(initialLibrary[0]?.steps ?? []);
  const [policy, setPolicy] = useState<PolicyState>(
    initialLibrary[0]?.policy ?? DEFAULT_POLICY,
  );
  const [notice, setNotice] = useState<EditorNotice | null>(null);
  const [testResult, setTestResult] = useState<EditorNotice | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [fault, setFault] = useState<FaultMode>("normal");
  const [newName, setNewName] = useState("");
  const [newTemplate, setNewTemplate] = useState(initialLibrary[0]?.id ?? "");
  const [newError, setNewError] = useState<string | null>(null);
  const extraRef = useRef(0);
  const saveFormRef = useRef<HTMLFormElement>(null);
  const submittedRef = useRef<{ id: string; steps: ChainStep[]; policy: PolicyState } | null>(null);
  const [saveState, saveAction] = useActionState(saveCombo, null);
  const closeModal = useCallback(() => setModalOpen(false), []);

  // The saved chain now lives in the database; mirror it locally so the dirty marker is truthful.
  useEffect(() => {
    const submitted = submittedRef.current;
    if (saveState === null || !submitted) return;
    submittedRef.current = null;
    setTestResult(null);
    if (saveState !== "saved") {
      setNotice({ tone: "warn", title: "Combo not saved", body: saveState });
      return;
    }
    setLibrary((current) =>
      current.map((combo) =>
        combo.id === submitted.id
          ? {
              ...combo,
              steps: submitted.steps,
              policy: submitted.policy,
              avgDiscountPct: blendRates(submitted.steps, modelById).discount,
            }
          : combo,
      ),
    );
    setNotice({
      tone: "success",
      title: "Changes saved",
      body: "Combo saved to this workspace.",
    });
  }, [saveState, modelById]);

  const selected = library.find((combo) => combo.id === selectedId) ?? library[0];
  if (!selected) {
    return (
      <ConsoleShell
        active="/combos"
        title="Combos Studio"
        eyebrow="Server-side routing bundles"
        balance={balance}
        edgeBadge={edgeBadge}
        user={user}
        openTicketsCount={openTicketsCount}
      >
        <p className={styles.pageLede}>
          Bundle multiple pooled models behind one alias with deterministic failover, sticky prompt
          caching, and per-route budget caps.
        </p>
        <p className={styles.pageLede}>
          No combos in this workspace yet. Create one from the seed data to start editing chains.
        </p>
      </ConsoleShell>
    );
  }
  const savedPolicy = selected.policy;
  const isSystemCombo = Boolean(selected.isSystem);
  const isReadOnlySystem = isSystemCombo && user?.role !== "admin";
  const priceIssue = priceError(policy.priceCeiling);
  const hedgeIssue = hedgeError(policy.hedgeMs);
  const invalid = priceIssue !== null || hedgeIssue !== null;

  const chainDirty =
    chain.length !== selected.steps.length ||
    chain.some((step, index) => {
      const base = selected.steps[index];
      return (
        !base ||
        base.uid !== step.uid ||
        base.modelId !== step.modelId ||
        base.cache !== step.cache
      );
    });
  const policyDirty =
    policy.stickyCache !== savedPolicy.stickyCache ||
    policy.reasoning !== savedPolicy.reasoning ||
    policy.priceCeiling !== savedPolicy.priceCeiling ||
    policy.hedgeMs !== savedPolicy.hedgeMs;
  const dirty = chainDirty || policyDirty;

  function clearFeedback() {
    setNotice(null);
    setTestResult(null);
  }

  function handleSelect(id: string) {
    if (id === selectedId) return;
    const target = library.find((combo) => combo.id === id);
    if (!target) return;
    setSelectedId(target.id);
    setChain(target.steps.map((step) => ({ ...step })));
    setPolicy({ ...target.policy });
    clearFeedback();
  }

  function handleModelChange(uid: string, modelId: string) {
    const model = modelById[modelId];
    setChain((current) =>
      current.map((step) =>
        step.uid === uid
          ? { ...step, modelId, cache: model?.cache ?? step.cache }
          : step,
      ),
    );
    clearFeedback();
  }

  function handleMove(uid: string, direction: -1 | 1) {
    setChain((current) => {
      const index = current.findIndex((step) => step.uid === uid);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      const moved = next[index];
      next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    clearFeedback();
  }

  function handleRemove(uid: string) {
    setChain((current) =>
      current.length <= 1 ? current : current.filter((step) => step.uid !== uid),
    );
    clearFeedback();
  }

  function handleAdd() {
    const used = new Set(chain.map((step) => step.modelId));
    const nextModel = models.find((model) => !used.has(model.id));
    if (!nextModel) return;
    extraRef.current += 1;
    const uid = `extra-${extraRef.current}`;
    setChain((current) => [
      ...current,
      {
        uid,
        modelId: nextModel.id,
        cache: nextModel.cache,
        trigger:
          chain.length < 2
            ? "On 429, 5xx, or TTFT over 1,200ms"
            : "On timeout or provider outage",
      },
    ]);
    clearFeedback();
  }

  function handlePolicyChange(patch: Partial<PolicyState>) {
    setPolicy((current) => ({ ...current, ...patch }));
    clearFeedback();
  }

  function handleSave() {
    if (invalid) return;
    submittedRef.current = {
      id: selected.id,
      steps: chain.map((step) => ({ ...step })),
      policy: { ...policy },
    };
    saveFormRef.current?.requestSubmit();
  }

  function handleDiscard() {
    setChain(selected.steps.map((step) => ({ ...step })));
    setPolicy({ ...savedPolicy });
    setNotice({
      tone: "info",
      title: "Reverted to the saved combo",
      body: "The draft chain and policy were replaced by the last saved version.",
    });
    setTestResult(null);
  }

  function handleTestFailover() {
    setNotice(null);
    const primary = chain[0];
    const primaryModel = primary ? modelById[primary.modelId] : undefined;
    if (chain.length < 2) {
      setTestResult({
        tone: "warn",
        title: "Single-step chain has no fallback",
        body: "A primary outage would fail the request. Add a fallback model to arm failover.",
      });
      return;
    }
    const fallback = modelById[chain[1].modelId];
    setTestResult({
      tone: "success",
      title: `Primary ${primaryModel?.name ?? "model"} answered in ${ms(primaryModel?.ttftMs ?? 0)}`,
      body: `Failover to ${fallback?.name ?? "the next step"} stays armed.`,
    });
  }

  function openModal() {
    setNewName("");
    setNewTemplate(selected.id);
    setNewError(null);
    setModalOpen(true);
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (name.length < 2) {
      setNewError("Enter a combo name with at least 2 characters.");
      return;
    }
    const slugPart = slugify(name);
    if (!slugPart) {
      setNewError("Use at least one letter or number in the name.");
      return;
    }
    const slug = `combo/${slugPart}`;
    if (library.some((combo) => combo.slug === slug)) {
      setNewError("That alias is already in use. Pick another name.");
      return;
    }

    const template = library.find((combo) => combo.id === newTemplate) ?? selected;
    const id = slugPart;
    const steps: ChainStep[] = template.steps.map((step, index) => ({
      ...step,
      uid: `${id}-${index}`,
    }));
    const templatePolicy = { ...template.policy };
    const entry: LibraryCombo = {
      id,
      slug,
      name,
      status: "active",
      description: "",
      volumePerWeek: 0,
      avgDiscountPct: blendRates(steps, modelById).discount,
      isSystem: false,
      steps,
      policy: templatePolicy,
    };

    setLibrary((current) => [...current, entry]);
    setSelectedId(id);
    setChain(steps.map((step) => ({ ...step })));
    setPolicy({ ...templatePolicy });
    setNotice({
      tone: "info",
      title: "Combo created",
      body: "Combo active in this workspace. Save changes to persist your custom alias.",
    });
    setTestResult(null);
    setModalOpen(false);
  }

  return (
    <ConsoleShell
      active="/combos"
      title="Combos Studio"
      eyebrow="Server-side routing bundles"
      balance={balance}
      edgeBadge={edgeBadge}
      user={user}
      openTicketsCount={openTicketsCount}
      actions={
        <button type="button" className="btn btn-solid" onClick={openModal}>
          + New combo
        </button>
      }
    >
      <p className={styles.pageLede}>
        Bundle multiple pooled models behind one alias with deterministic failover, sticky prompt
        caching, and per-route budget caps.
      </p>

      <div className={styles.studioShell}>
        <ComboList
          combos={library}
          modelById={modelById}
          selectedId={selected.id}
          userRole={user?.role}
          onSelect={handleSelect}
        />

        <div className={styles.workbench}>
          <div className={styles.leftCol}>
            <div className={`cg-card ${styles.editorCard}`}>
              <form ref={saveFormRef} action={saveAction}>
                <input type="hidden" name="comboId" value={selected.id} />
                <input type="hidden" name="slug" value={selected.slug} />
                <input type="hidden" name="name" value={selected.name} />
                <input type="hidden" name="status" value={selected.status} />
                <input type="hidden" name="description" value={selected.description} />
                {chain.map((step, index) => (
                  <Fragment key={step.uid}>
                    <input type="hidden" name="stepModelId" value={step.modelId} />
                    <input type="hidden" name="stepRole" value={roleLabel(index)} />
                    <input type="hidden" name="stepTrigger" value={step.trigger} />
                    <input type="hidden" name="stepCache" value={step.cache} />
                    <input
                      type="hidden"
                      name="stepRate"
                      value={String(modelById[step.modelId]?.poolIn ?? 0)}
                    />
                  </Fragment>
                ))}
                <input type="hidden" name="policyStickyCache" value={policy.stickyCache ? "on" : ""} />
                <input type="hidden" name="policyReasoning" value={policy.reasoning} />
                <input type="hidden" name="policyPriceCeiling" value={policy.priceCeiling} />
                <input type="hidden" name="policyHedgeMs" value={policy.hedgeMs} />
                <ChainEditor
                  models={models}
                  modelById={modelById}
                  slug={selected.slug}
                  steps={chain}
                  dirty={dirty}
                  invalid={invalid}
                  isSystem={isSystemCombo}
                  readOnly={isReadOnlySystem}
                  notice={notice}
                  testResult={testResult}
                  onModelChange={handleModelChange}
                  onMove={handleMove}
                  onRemove={handleRemove}
                  onAdd={handleAdd}
                  onSave={handleSave}
                  onDiscard={handleDiscard}
                  onTestFailover={handleTestFailover}
                />
              </form>
            </div>

            <div className={`cg-card ${styles.policyCard}`}>
              <PolicyGrid
                slug={selected.slug}
                policy={policy}
                disabled={isReadOnlySystem}
                onChange={handlePolicyChange}
                showUsage={false}
              />
            </div>
          </div>

          <div className={styles.rightCol}>
            <PacketFlowSim
              comboSlug={selected.slug}
              steps={chain}
              fault={fault}
              onFaultChange={setFault}
            />

            <aside className={`silk-aurora-card ${styles.econCard}`} aria-label="Live unit economics">
              <SilkCanvas />
              <div className={styles.econTop}>
                <div>
                  <span className={styles.econEyebrow}>Live Unit Economics</span>
                  <p className={styles.econMainVal}>
                    -{Math.round(blendRates(chain, modelById).discount)}%
                  </p>
                  <p className={styles.simSub}>
                    Blended savings vs official single-provider APIs
                  </p>
                </div>
              </div>
              <div className={styles.econRows}>
                <div className={styles.econRow}>
                  <span className={styles.econKey}>Route alias</span>
                  <span className={styles.econVal}>{selected.slug}</span>
                </div>
                <div className={styles.econRow}>
                  <span className={styles.econKey}>Chain depth</span>
                  <span className={styles.econVal}>{chain.length} nodes</span>
                </div>
                <div className={styles.econRow}>
                  <span className={styles.econKey}>Blended input</span>
                  <span className={`${styles.econVal} ${styles.econValBlue}`}>
                    $
                    {chain
                      .reduce((sum, step, idx) => {
                        const weight =
                          Math.pow(2, chain.length - 1 - idx) /
                          (Math.pow(2, chain.length) - 1);
                        return sum + (modelById[step.modelId]?.poolIn ?? 0) * weight;
                      }, 0)
                      .toFixed(3)}
                    /1M
                  </span>
                </div>
                <div className={styles.econRow}>
                  <span className={styles.econKey}>Hedge budget</span>
                  <span className={styles.econVal}>
                    {policy.hedgeMs ? `${policy.hedgeMs}ms race` : "Off"}
                  </span>
                </div>
              </div>
            </aside>

            <DropInUsageCard slug={selected.slug} />
          </div>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title="New combo"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeModal}>
              Cancel
            </button>
            <button type="submit" form="new-combo-form" className="btn btn-solid">
              Create combo
            </button>
          </>
        }
      >
        <form id="new-combo-form" className={styles.modalForm} onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="combo-name">Combo name</label>
            <input
              id="combo-name"
              className="input"
              type="text"
              value={newName}
              onChange={(event) => {
                setNewName(event.currentTarget.value);
                setNewError(null);
              }}
              placeholder="Latency Shield"
              autoComplete="off"
              maxLength={40}
            />
            <p className="field-hint">A readable label for the studio list.</p>
          </div>

          <div className="field">
            <label htmlFor="combo-template">Start from</label>
            <SelectMenu
              id="combo-template"
              ariaLabel="Start from template"
              value={newTemplate}
              onChange={(nextVal) => {
                setNewTemplate(nextVal);
                setNewError(null);
              }}
              options={library.map((combo) => ({
                value: combo.id,
                label: combo.name,
                hint: combo.slug,
                badge: `${combo.steps.length} steps`,
              }))}
            />
            <p className="field-hint">
              The template copies the saved chain and policy of an existing combo.
            </p>
          </div>

          <div className={styles.aliasPreview}>
            <span className={styles.aliasPreviewLabel}>Alias</span>
            <span className={styles.aliasPreviewValue}>
              {newName.trim() ? `combo/${slugify(newName)}` : "combo/"}
            </span>
          </div>

          {newError ? (
            <p className={styles.formError} role="alert">
              {newError}
            </p>
          ) : null}
        </form>
      </Modal>
    </ConsoleShell>
  );
}
