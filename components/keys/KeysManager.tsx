"use client";

import Pagination, { paginateItems } from "@/components/ui/Pagination";
import SelectMenu from "@/components/ui/SelectMenu";

import {
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { createKey, revokeKey as revokeKeyAction } from "@/app/keys/actions";
import Tabs from "@/components/ui/Tabs";
import Modal from "@/components/ui/Modal";
import CopyButton from "@/components/ui/CopyButton";
import InlineNotice from "@/components/ui/InlineNotice";
import CodeBlock from "@/components/ui/CodeBlock";
import SpendBar from "@/components/ui/SpendBar";
import StatusChip from "@/components/ui/StatusChip";
import { CloseIcon, KeyIcon, RefreshIcon, ShieldIcon } from "@/components/ui/icons";
import { classNames, usd } from "@/lib/format";
import { type ApiKeyRow, type Combo, type PolicyRow } from "@/lib/data";
import s from "../../app/keys/keys.module.css";

interface KeysManagerProps {
  initialKeys: ApiKeyRow[];
  policies: PolicyRow[];
  combos: Combo[];
}

const CAP_MAX = 100000;

function randomHex(bytes: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buffer = new Uint8Array(bytes);
    crypto.getRandomValues(buffer);
    return Array.from(buffer, (value) => value.toString(16).padStart(2, "0")).join("");
  }
  let output = "";
  for (let index = 0; index < bytes * 2; index += 1) {
    output += Math.floor(Math.random() * 16).toString(16);
  }
  return output;
}

function makeSecret(): string {
  return `sk-cg-${randomHex(16)}`;
}

function maskSecret(secret: string): string {
  const body = secret.replace("sk-cg-", "");
  return `sk-cg-${body.slice(0, 4)}...${body.slice(-4)}`;
}

export default function KeysManager({ initialKeys, policies, combos }: KeysManagerProps) {
  const router = useRouter();
  const [keys, setKeys] = useState<ApiKeyRow[]>(() =>
    initialKeys.map((key) => ({ ...key, allowedRoutes: [...key.allowedRoutes] })),
  );
  const [tab, setTab] = useState("keys");
  const [rotatedId, setRotatedId] = useState<string | null>(null);
  const [revoked, setRevoked] = useState<{ key: ApiKeyRow; index: number } | null>(null);
  const [newSecret, createKeyAction, creating] = useActionState<string | null, FormData>(
    createKey,
    null,
  );
  const createNameId = useId().replace(/:/g, "");
  const createRoutesId = useId().replace(/:/g, "");
  const createCapId = useId().replace(/:/g, "");

  // Revalidated rows replace the local copy, so a server-created or revoked key is reflected here.
  useEffect(() => {
    setKeys(initialKeys.map((key) => ({ ...key, allowedRoutes: [...key.allowedRoutes] })));
  }, [initialKeys]);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [createRoute, setCreateRoute] = useState("All models");
  const pagedKeys = paginateItems(keys, page, pageSize);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftRoutes, setDraftRoutes] = useState<string[]>(["All models"]);
  const [draftCap, setDraftCap] = useState("100");
  const [draftErrors, setDraftErrors] = useState<{
    name?: string;
    routes?: string;
    cap?: string;
  }>({});
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [createdRoutes, setCreatedRoutes] = useState<string[]>([]);
  const [createdCap, setCreatedCap] = useState(0);

  const [editKey, setEditKey] = useState<ApiKeyRow | null>(null);
  const [capDraft, setCapDraft] = useState("");
  const [capError, setCapError] = useState("");

  const [revokeKey, setRevokeKey] = useState<ApiKeyRow | null>(null);

  const nameId = useId().replace(/:/g, "");
  const capId = useId().replace(/:/g, "");
  const routesId = useId().replace(/:/g, "");
  const generateFormId = useId().replace(/:/g, "");
  const capFormId = useId().replace(/:/g, "");
  const secretRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (createdSecret) secretRef.current?.focus();
  }, [createdSecret]);

  useEffect(() => {
    if (revoked) undoRef.current?.focus();
  }, [revoked]);

  const routeOptions = useMemo(
    () => [
      { value: "All models", label: "All models", hint: "Every route in this workspace" },
      ...combos.map((combo) => ({
        value: combo.slug,
        label: combo.name,
        hint: combo.slug,
      })),
    ],
    [combos],
  );

  const totals = useMemo(() => {
    const cap = keys.reduce((sum, key) => sum + key.cap, 0);
    const spend = keys.reduce((sum, key) => sum + key.spend, 0);
    return { cap, spend, headroom: Math.max(0, cap - spend) };
  }, [keys]);

  function handleTab(next: string) {
    if (next === "logs") {
      router.push("/logs");
      return;
    }
    setTab(next);
  }

  function openGenerate() {
    setDraftName("");
    setDraftRoutes(["All models"]);
    setDraftCap("100");
    setDraftErrors({});
    setCreatedSecret(null);
    setCreatedRoutes([]);
    setCreatedCap(0);
    setGenerateOpen(true);
  }

  function closeGenerate() {
    setGenerateOpen(false);
    setCreatedSecret(null);
    setDraftErrors({});
  }

  function toggleDraftRoute(route: string) {
    setDraftErrors((previous) => ({ ...previous, routes: undefined }));
    if (route === "All models") {
      setDraftRoutes(["All models"]);
      return;
    }
    setDraftRoutes((previous) => {
      const withoutAll = previous.filter((entry) => entry !== "All models");
      if (withoutAll.includes(route)) {
        return withoutAll.filter((entry) => entry !== route);
      }
      return [...withoutAll, route];
    });
  }

  function submitGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { name?: string; routes?: string; cap?: string } = {};
    const name = draftName.trim();
    const cap = Number(draftCap);

    if (!name) {
      nextErrors.name = "Enter a name for this credential.";
    } else if (name.length > 48) {
      nextErrors.name = "Keep the name to 48 characters or fewer.";
    }
    if (draftRoutes.length === 0) {
      nextErrors.routes = "Select at least one route.";
    }
    if (!Number.isFinite(cap) || cap < 1 || cap > CAP_MAX) {
      nextErrors.cap = `Enter a spend limit between $1 and ${usd(CAP_MAX, 0)}.`;
    }

    setDraftErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const secret = makeSecret();
    const routes = [...draftRoutes];
    const roundedCap = Math.round(cap);
    const newKey: ApiKeyRow = {
      id: `key_${Date.now().toString(36)}`,
      name,
      prefix: maskSecret(secret),
      allowedRoutes: routes,
      spend: 0,
      cap: roundedCap,
      lastUsed: "Never",
      zeroRetention: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setKeys((previous) => [newKey, ...previous]);
    setPage(1);
    setRevoked(null);
    setCreatedSecret(secret);
    setCreatedRoutes(routes);
    setCreatedCap(roundedCap);
  }

  function openEdit(key: ApiKeyRow) {
    setEditKey(key);
    setCapDraft(String(key.cap));
    setCapError("");
  }

  function closeEdit() {
    setEditKey(null);
    setCapError("");
  }

  function submitCap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editKey) return;
    const value = Number(capDraft);
    if (!Number.isFinite(value) || value < 1 || value > CAP_MAX) {
      setCapError(`Enter a spend limit between $1 and ${usd(CAP_MAX, 0)}.`);
      return;
    }
    const rounded = Math.round(value);
    if (rounded < editKey.spend) {
      setCapError(`Cap must cover the ${usd(editKey.spend)} already spent on this key.`);
      return;
    }
    setKeys((previous) =>
      previous.map((key) => (key.id === editKey.id ? { ...key, cap: rounded } : key)),
    );
    closeEdit();
  }

  function rotateKey(key: ApiKeyRow) {
    const secret = makeSecret();
    setKeys((previous) =>
      previous.map((entry) =>
        entry.id === key.id ? { ...entry, prefix: maskSecret(secret) } : entry,
      ),
    );
    setRotatedId(key.id);
  }

  function confirmRevoke() {
    if (!revokeKey) return;
    const index = keys.findIndex((key) => key.id === revokeKey.id);
    if (index === -1) {
      setRevokeKey(null);
      return;
    }
    const removed = keys[index];
    setKeys((previous) => previous.filter((key) => key.id !== revokeKey.id));
    setRevoked({ key: removed, index });
    if (rotatedId === removed.id) setRotatedId(null);
    setRevokeKey(null);
  }

  function undoRevoke() {
    if (!revoked) return;
    const restored = revoked;
    setKeys((previous) => {
      const next = [...previous];
      next.splice(Math.min(restored.index, next.length), 0, restored.key);
      return next;
    });
    setRevoked(null);
  }

  return (
    <div className={s.page}>
      <div className={s.tabsRow}>
        <Tabs
          items={[
            { id: "keys", label: `API keys (${keys.length})` },
            { id: "logs", label: "Request logs" },
            { id: "limits", label: "Rate limits" },
          ]}
          value={tab}
          onChange={handleTab}
          ariaLabel="Developer sections"
        />
      </div>

      <div role="tabpanel" id="panel-logs" aria-labelledby="tab-logs" hidden />

      <div
        role="tabpanel"
        id="panel-keys"
        aria-labelledby="tab-keys"
        className={s.panel}
        hidden={tab !== "keys"}
      >
        <section className={s.card} aria-labelledby="create-key-heading">
          <header className={s.cardHead}>
            <div className={s.cardHeading}>
              <h2 className={s.cardTitle} id="create-key-heading">
                Create API key
              </h2>
              <p className={s.cardSub}>
                The secret is hashed before it is stored and shown only once.
              </p>
            </div>
          </header>

          <form className={s.quickCreateRow} action={createKeyAction}>
            <div className="field">
              <label htmlFor={createNameId}>Key name</label>
              <input
                className="input"
                id={createNameId}
                name="name"
                type="text"
                maxLength={48}
                required
                placeholder="Production coding agent"
              />
            </div>

            <div className="field">
              <label htmlFor={createRoutesId}>Allowed routes</label>
              <SelectMenu
                id={createRoutesId}
                name="allowedRoutes"
                ariaLabel="Allowed routes"
                value={createRoute}
                onChange={setCreateRoute}
                minMenuWidth={240}
                options={routeOptions.map((route) => ({
                  value: route.value,
                  label: route.label,
                  hint: route.hint,
                }))}
              />
            </div>

            <div className="field">
              <label htmlFor={createCapId}>Hard cap (USD)</label>
              <input
                className="input"
                id={createCapId}
                name="cap"
                type="number"
                inputMode="decimal"
                min={1}
                max={CAP_MAX}
                step={1}
                defaultValue={100}
                required
              />
            </div>

            <div className={s.quickCreateAction}>
              <button type="submit" className="btn btn-solid" disabled={creating}>
                {creating ? "Creating..." : "Create key"}
              </button>
            </div>
          </form>

          {newSecret ? (
            <output className={s.inlineSecretBox} aria-label="New API key">
              <span className={s.legend}>Copy this key now · shown once</span>
              <code className="mono">{newSecret}</code>
              <span className={s.secretActions}>
                <CopyButton value={newSecret} label="Copy key" variant="outline" />
              </span>
            </output>
          ) : null}
        </section>

        <section className={s.card} aria-labelledby="keys-heading">
          <header className={s.cardHead}>
            <div className={s.cardHeading}>
              <h2 className={s.cardTitle} id="keys-heading">
                Active gateway credentials
              </h2>
              <p className={s.cardSub}>
                {keys.length} {keys.length === 1 ? "credential" : "credentials"} ·{" "}
                {usd(totals.spend)} of {usd(totals.cap)} committed. Spend caps are hard limits
                checked before dispatch.
              </p>
            </div>
            <div className={s.headActions}>
              <div className={s.headSpend}>
                <span className={s.headSpendLabel}>Committed spend</span>
                <SpendBar value={totals.spend} cap={totals.cap} />
              </div>
              <button type="button" className="btn btn-outline" onClick={openGenerate}>
                Multi-route key modal
              </button>
            </div>
          </header>

          {keys.length === 0 ? (
            <div className={s.empty}>
              <span className={s.emptyIcon} aria-hidden="true">
                <KeyIcon size={20} />
              </span>
              <h3 className={s.emptyTitle}>All keys revoked</h3>
              <p className={s.emptyText}>
                No credential can reach the gateway. Create a secret to restore access for this
                workspace.
              </p>
              <button type="button" className="btn btn-solid" onClick={openGenerate}>
                Create API secret
              </button>
            </div>
          ) : (
            <div className={s.tableWrap}>
              <table className={classNames("table", s.table)}>
                <caption className="cg-visually-hidden">
                  Active API keys with allowed routes, spend limits, retention state and last use.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Credential and prefix</th>
                    <th scope="col">Allowed routes</th>
                    <th scope="col">Spend / limit</th>
                    <th scope="col">Retention</th>
                    <th scope="col">Last used</th>
                    <th scope="col" className="num">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedKeys.items.map((key) => (
                    <tr key={key.id}>
                      <td>
                        <span className={s.keyCell}>
                          <span className={s.keyName}>{key.name}</span>
                          <span className={s.keyPrefixRow}>
                            <span className={s.keyPrefix}>{key.prefix}</span>
                            {rotatedId === key.id ? (
                              <span className={s.rotateNote} role="status">
                                new prefix
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td>
                        <span className={s.routeTags}>
                          {key.allowedRoutes.map((route) => (
                            <span
                              className={s.routeTag}
                              data-combo={route !== "All models" ? "true" : undefined}
                              key={route}
                            >
                              {route}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td>
                        <span className={s.spendCell}>
                          <SpendBar value={key.spend} cap={key.cap} />
                        </span>
                      </td>
                      <td>
                        <StatusChip
                          tone={key.zeroRetention ? "success" : "neutral"}
                          label={key.zeroRetention ? "Enforced" : "Not set"}
                          dot={key.zeroRetention}
                        />
                      </td>
                      <td className={s.lastUsed}>{key.lastUsed}</td>
                      <td className="num">
                        <div className={s.actions}>
                          <button
                            type="button"
                            className={s.iconButton}
                            onClick={() => openEdit(key)}
                            aria-label={`Edit spend limit for ${key.name}`}
                            title="Edit spend limit"
                          >
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 16 16"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              aria-hidden="true"
                            >
                              <path d="M2.5 4.5h11M2.5 11.5h11" strokeLinecap="round" />
                              <circle cx="6" cy="4.5" r="1.6" />
                              <circle cx="10.5" cy="11.5" r="1.6" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className={s.iconButton}
                            onClick={() => rotateKey(key)}
                            aria-label={`Rotate key for ${key.name}`}
                            title="Rotate key"
                          >
                            <RefreshIcon size={15} />
                          </button>
                          <button
                            type="button"
                            className={classNames(s.iconButton, s.iconDanger)}
                            onClick={() => setRevokeKey(key)}
                            aria-label={`Revoke key ${key.name}`}
                            title="Revoke key"
                          >
                            <CloseIcon size={15} />
                          </button>
                          <form action={revokeKeyAction}>
                            <input type="hidden" name="id" value={key.id} />
                            <button
                              type="submit"
                              className={s.undoButton}
                              aria-label={`Delete key ${key.name} from the database`}
                              title="Delete key permanently"
                            >
                              Delete
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            page={pagedKeys.page}
            pageSize={pagedKeys.pageSize}
            totalItems={pagedKeys.totalItems}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            pageSizeOptions={[6, 10, 20]}
            itemLabel="API keys"
          />

          {revoked ? (
            <div className={s.undoBar}>
              <p className={s.undoText} role="status">
                Key revoked: {revoked.key.name}. Requests with {revoked.key.prefix} are now blocked.
              </p>
              <button type="button" className={s.undoButton} onClick={undoRevoke} ref={undoRef}>
                Undo revoke
              </button>
            </div>
          ) : null}

          <p className={s.attestation}>
            <span className={s.attestationIcon} aria-hidden="true">
              <ShieldIcon size={14} />
            </span>
            Zero data retention: prompt and completion bodies are purged from volatile RAM before
            the response closes. Request metadata is kept for billing.
          </p>
        </section>
      </div>

      <div
        role="tabpanel"
        id="panel-limits"
        aria-labelledby="tab-limits"
        className={s.panel}
        hidden={tab !== "limits"}
      >
        <section className={s.card} aria-labelledby="limits-heading">
          <header className={s.cardHead}>
            <div className={s.cardHeading}>
              <h2 className={s.cardTitle} id="limits-heading">
                Guardrails and spend limits
              </h2>
              <p className={s.cardSub}>
                Policies run at the edge proxy before dispatch. A request over a hard limit is
                rejected without a partial charge.
              </p>
            </div>
          </header>

          <div className={s.ledger}>
            <div className={s.ledgerCell}>
              <span className={s.ledgerLabel}>Active credentials</span>
              <span className={s.ledgerValue}>{keys.length}</span>
            </div>
            <div className={s.ledgerCell}>
              <span className={s.ledgerLabel}>Combined limit</span>
              <span className={s.ledgerValue}>{usd(totals.cap, 0)}</span>
            </div>
            <div className={s.ledgerCell}>
              <span className={s.ledgerLabel}>Remaining headroom</span>
              <span className={s.ledgerValue}>{usd(totals.headroom, 0)}</span>
            </div>
            <div className={s.ledgerCell}>
              <span className={s.ledgerLabel}>Committed spend</span>
              <span className={s.ledgerValue}>{usd(totals.spend)}</span>
            </div>
          </div>

          <div className={s.combined}>
            <div className={s.combinedRow}>
              <span className={s.combinedLabel}>Combined limit usage across active credentials</span>
              <span className={s.combinedFigures}>
                {usd(totals.spend)} <span className={s.combinedCap}>/ {usd(totals.cap)}</span>
              </span>
            </div>
            <SpendBar value={totals.spend} cap={totals.cap} />
          </div>

          <div className={s.rateGrid}>
            <div className={s.rateSection}>
              <h3 className={s.sectionTitle}>Edge policies</h3>
              <p className={s.sectionSub}>Applied to every route in the workspace.</p>
              <div className={s.tableWrap}>
                <table className={classNames("table", s.policyTable)}>
                  <caption className="cg-visually-hidden">
                    Guardrail policies with scope, action and enforcement state
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Policy</th>
                      <th scope="col">Scope</th>
                      <th scope="col">Action</th>
                      <th scope="col" className="num">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {policies.map((policy) => (
                      <tr key={policy.id}>
                        <td>
                          <span className={s.policyName}>
                            <span className={s.policyTitle}>{policy.name}</span>
                            <span className={s.policyDetail}>{policy.detail}</span>
                          </span>
                        </td>
                        <td className="mono">{policy.scope}</td>
                        <td className={s.policyAction}>{policy.action}</td>
                        <td className="num">
                          <StatusChip
                            tone={policy.status === "enforced" ? "info" : "neutral"}
                            label={policy.status === "enforced" ? "Enforced" : "Available"}
                            dot={policy.status === "enforced"}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className={s.rateSection}>
              <h3 className={s.sectionTitle}>Per-credential headroom</h3>
              <p className={s.sectionSub}>Spend measured against each limit.</p>
              {keys.length === 0 ? (
                <p className={s.noKeys}>
                  No active credentials. Create a secret to set a spend limit and route traffic.
                </p>
              ) : (
                <div className={s.tableWrap}>
                  <table className={classNames("table", s.headroomTable)}>
                    <caption className="cg-visually-hidden">
                      Spend and remaining headroom for each active credential
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Credential</th>
                        <th scope="col" className="num">
                          Spent
                        </th>
                        <th scope="col" className="num">
                          Limit
                        </th>
                        <th scope="col" className="num">
                          Headroom
                        </th>
                        <th scope="col" className="num">
                          State
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {keys.map((key) => {
                        const atCap = key.spend >= key.cap;
                        return (
                          <tr key={key.id}>
                            <td>
                              <span className={s.keyName}>{key.name}</span>
                            </td>
                            <td className="num">
                              <span className={s.headroomValue}>{usd(key.spend)}</span>
                            </td>
                            <td className="num">
                              <span className={s.headroomValue}>{usd(key.cap)}</span>
                            </td>
                            <td className="num">
                              <span className={s.headroomValue}>
                                {usd(Math.max(0, key.cap - key.spend))}
                              </span>
                            </td>
                            <td className="num">
                              <span className={s.headroomState} data-at={atCap ? "true" : "false"}>
                                {atCap ? "At limit" : "Within limit"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <Modal
        open={generateOpen}
        onClose={closeGenerate}
        title={createdSecret ? "Your new secret" : "Create API secret"}
        width={460}
        footer={
          createdSecret ? (
            <button type="button" className="btn btn-solid" onClick={closeGenerate}>
              Done
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-ghost" onClick={closeGenerate}>
                Cancel
              </button>
              <button type="submit" form={generateFormId} className="btn btn-solid">
                Create credential
              </button>
            </>
          )
        }
      >
        {createdSecret ? (
          <div className={s.secretBox}>
            <InlineNotice tone="warn" title="This secret is shown once">
              Copy it now. Closing this dialog removes the full secret from the page. Only the masked
              prefix stays visible.
            </InlineNotice>
            <div
              className={s.secretFocus}
              ref={secretRef}
              tabIndex={-1}
              role="group"
              aria-label="One-time secret key"
            >
              <CodeBlock code={createdSecret} language="bash" />
            </div>
            <div className={s.secretActions}>
              <CopyButton value={createdSecret} label="Copy secret" variant="outline" />
            </div>
            <dl className={s.revealMeta}>
              <div>
                <dt>Allowed routes</dt>
                <dd>{createdRoutes.join(", ")}</dd>
              </div>
              <div>
                <dt>Spend limit</dt>
                <dd>{usd(createdCap)}</dd>
              </div>
              <div>
                <dt>Zero retention</dt>
                <dd>Enforced</dd>
              </div>
            </dl>
            <p className={s.hint}>
              No request left this browser. The credential row is stored in local state for this
              session.
            </p>
          </div>
        ) : (
          <form className={s.formGrid} id={generateFormId} onSubmit={submitGenerate} noValidate>
            <div className="field">
              <label htmlFor={nameId}>Credential name</label>
              <input
                className="input"
                id={nameId}
                name="name"
                type="text"
                value={draftName}
                maxLength={48}
                placeholder="Production coding agent"
                onChange={(event) => {
                  setDraftName(event.currentTarget.value);
                  setDraftErrors((previous) => ({ ...previous, name: undefined }));
                }}
                aria-invalid={draftErrors.name ? "true" : "false"}
                aria-describedby={draftErrors.name ? `${nameId}-error` : undefined}
              />
              {draftErrors.name ? (
                <p className={s.fieldError} id={`${nameId}-error`} role="alert">
                  Error: {draftErrors.name}
                </p>
              ) : (
                <p className="field-hint">Use a name that identifies the system holding the credential.</p>
              )}
            </div>

            <div
              className={s.choiceGroup}
              role="group"
              aria-labelledby={routesId}
              aria-describedby={draftErrors.routes ? `${routesId}-error` : undefined}
            >
              <p className={s.legend} id={routesId}>
                Allowed routes
              </p>
              <div className={s.routeList}>
                {routeOptions.map((route) => (
                  <label className={s.routeRow} key={route.value}>
                    <input
                      type="checkbox"
                      name="routes"
                      value={route.value}
                      checked={draftRoutes.includes(route.value)}
                      onChange={() => toggleDraftRoute(route.value)}
                    />
                    <span className={s.routeLabel}>{route.label}</span>
                    <span className={s.routeHint}>{route.hint}</span>
                  </label>
                ))}
              </div>
              {draftErrors.routes ? (
                <p className={s.fieldError} id={`${routesId}-error`} role="alert">
                  Error: {draftErrors.routes}
                </p>
              ) : (
                <p className={s.hint}>Requests to an unlisted route are rejected at the edge.</p>
              )}
            </div>

            <div className="field">
              <label htmlFor={capId}>Hard spend cap</label>
              <div
                className={classNames(s.capField, draftErrors.cap ? s.capFieldInvalid : undefined)}
              >
                <span className={s.capAffix} aria-hidden="true">
                  $
                </span>
                <input
                  className={s.capInput}
                  id={capId}
                  name="cap"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={CAP_MAX}
                  step={1}
                  value={draftCap}
                  onChange={(event) => {
                    setDraftCap(event.currentTarget.value);
                    setDraftErrors((previous) => ({ ...previous, cap: undefined }));
                  }}
                  aria-invalid={draftErrors.cap ? "true" : "false"}
                  aria-describedby={draftErrors.cap ? `${capId}-error` : `${capId}-hint`}
                />
                <span className={s.capAffix} aria-hidden="true">
                  USD
                </span>
              </div>
              {draftErrors.cap ? (
                <p className={s.fieldError} id={`${capId}-error`} role="alert">
                  Error: {draftErrors.cap}
                </p>
              ) : (
                <p className="field-hint" id={`${capId}-hint`}>
                  Requests stop when the credential reaches this amount. Cap range $1 to{" "}
                  {usd(CAP_MAX, 0)}.
                </p>
              )}
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={editKey !== null}
        onClose={closeEdit}
        title={editKey ? `Edit limit for ${editKey.name}` : "Edit limit"}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeEdit}>
              Cancel
            </button>
            <button type="submit" form={capFormId} className="btn btn-solid">
              Save limit
            </button>
          </>
        }
      >
        {editKey ? (
          <form className={s.formGrid} id={capFormId} onSubmit={submitCap} noValidate>
            <p className={s.hint}>
              Current spend is {usd(editKey.spend)} of {usd(editKey.cap)}. Lowering the limit
              below current spend is not allowed.
            </p>
            <div className="field">
              <label htmlFor={`${capFormId}-cap`}>Spend limit</label>
              <div className={classNames(s.capField, capError ? s.capFieldInvalid : undefined)}>
                <span className={s.capAffix} aria-hidden="true">
                  $
                </span>
                <input
                  className={s.capInput}
                  id={`${capFormId}-cap`}
                  name="cap"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={CAP_MAX}
                  step={1}
                  value={capDraft}
                  onChange={(event) => {
                    setCapDraft(event.currentTarget.value);
                    setCapError("");
                  }}
                  aria-invalid={capError ? "true" : "false"}
                  aria-describedby={capError ? `${capFormId}-error` : undefined}
                />
                <span className={s.capAffix} aria-hidden="true">
                  USD
                </span>
              </div>
              {capError ? (
                <p className={s.fieldError} id={`${capFormId}-error`} role="alert">
                  Error: {capError}
                </p>
              ) : (
                <p className="field-hint">Whole dollars, from $1 to {usd(CAP_MAX, 0)}.</p>
              )}
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={revokeKey !== null}
        onClose={() => setRevokeKey(null)}
        title={revokeKey ? `Revoke ${revokeKey.name}?` : "Revoke credential"}
        width={420}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRevokeKey(null)}>
              Cancel
            </button>
            <button type="button" className={s.dangerButton} onClick={confirmRevoke}>
              Revoke credential
            </button>
          </>
        }
      >
        {revokeKey ? (
          <div className={s.formGrid}>
            <p className={s.hint}>
              Requests signed with {revokeKey.prefix} stop immediately. The credential cannot be restored
              after this session, and any client still holding it will fail.
            </p>
            <p className={s.hint}>
              Spend recorded so far, {usd(revokeKey.spend)}, stays on the account.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
