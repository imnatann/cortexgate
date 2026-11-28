"use client";

import { useActionState, useCallback, useState } from "react";
import Link from "next/link";
import Tabs from "@/components/ui/Tabs";
import Modal from "@/components/ui/Modal";
import { LockIcon, WalletIcon } from "@/components/ui/icons";
import { signIn, signUp } from "@/app/auth/actions";
import { classNames, usd } from "@/lib/format";
import { starterGrantUsd } from "@/lib/data";
import styles from "@/app/auth/auth.module.css";

type Mode = "create" | "signin";
type Role = "developer" | "publisher";

const TABS = [
  { id: "create", label: "Create account" },
  { id: "signin", label: "Sign in" },
];

const COPY: Record<Mode, { title: string; sub: string; submit: string; pending: string }> = {
  create: {
    title: `Claim your ${usd(starterGrantUsd)} API credit`,
    sub: "Pay-as-you-go pooled inference. Credits do not expire and there is no monthly plan.",
    submit: "Create account and API key",
    pending: "Provisioning demo key",
  },
  signin: {
    title: "Sign in to your gateway",
    sub: "Your keys, spend caps and traces are where you left them.",
    submit: "Sign in to the console",
    pending: "Opening demo workspace",
  },
};

function GitHubGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
    </svg>
  );
}

function GoogleGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20.4 12.2a8.4 8.4 0 1 1-2.6-6.1" />
      <path d="M20.4 12.2h-7.8" />
    </svg>
  );
}

function EyeGlyph({ open }: { open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.6" />
      {open ? null : <path d="M4.5 19.5 19.5 4.5" />}
    </svg>
  );
}

function AlertGlyph() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.8v3.9M8 11v.7" />
    </svg>
  );
}

export default function AuthForm({ next }: { next: string }) {
  const [mode, setMode] = useState<Mode>("create");
  const [role, setRole] = useState<Role>("developer");
  const [showPassword, setShowPassword] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<string | null>(null);
  const [signInErrors, signInAction, signInPending] = useActionState(signIn, null);
  const [signUpErrors, signUpAction, signUpPending] = useActionState(signUp, null);

  const closeOauth = useCallback(() => setOauthProvider(null), []);

  function changeMode(next: string) {
    if (next !== "create" && next !== "signin") return;
    if (next === mode) return;
    setMode(next);
  }

  return (
    <>
      <div className={styles.card}>
        <div className={styles.tabsRow}>
          <Tabs items={TABS} value={mode} onChange={changeMode} ariaLabel="Account access" />
        </div>

        {TABS.map((tab) => {
          const tabMode: Mode = tab.id === "signin" ? "signin" : "create";
          const active = tabMode === mode;
          const copy = COPY[tabMode];
          const emailId = `${tabMode}-email`;
          const emailErrorId = `${tabMode}-email-error`;
          const passwordId = `${tabMode}-password`;
          const passwordErrorId = `${tabMode}-password-error`;
          const passwordHintId = `${tabMode}-password-hint`;
          const action = tabMode === "create" ? signUpAction : signInAction;
          const actionErrors = (tabMode === "create" ? signUpErrors : signInErrors) ?? {};
          const actionPending = tabMode === "create" ? signUpPending : signInPending;
          const pending = actionPending && active;

          return (
            <div
              key={tab.id}
              role="tabpanel"
              id={`panel-${tabMode}`}
              aria-labelledby={`tab-${tabMode}`}
              hidden={!active}
              className={styles.panel}
            >
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle} id={`${tabMode}-title`}>
                  {copy.title}
                </h2>
                <p className={styles.cardSub}>{copy.sub}</p>
              </div>

              <div className={styles.oauthStack}>
                <button
                  type="button"
                  className={styles.oauth}
                  aria-haspopup="dialog"
                  onClick={() => setOauthProvider("GitHub")}
                >
                  <span className={styles.oauthIcon}>
                    <GitHubGlyph />
                  </span>
                  Continue with GitHub
                </button>
                <button
                  type="button"
                  className={styles.oauth}
                  aria-haspopup="dialog"
                  onClick={() => setOauthProvider("Google")}
                >
                  <span className={styles.oauthIcon}>
                    <GoogleGlyph />
                  </span>
                  Continue with Google
                </button>
                <button
                  type="button"
                  className={styles.oauth}
                  aria-haspopup="dialog"
                  onClick={() => setOauthProvider("Solana or EVM wallet")}
                >
                  <WalletIcon size={16} />
                  Connect Solana or EVM wallet
                </button>
              </div>

              <div className={styles.dividerRow}>
                <span className={styles.dividerLabel}>Or continue with email</span>
              </div>

              <form
                className={styles.formStack}
                action={action}
                method="post"
                aria-labelledby={`${tabMode}-title`}
                noValidate
                aria-busy={pending}
              >
                <input type="hidden" name="next" value={next} />
                <div className={classNames("field", styles.fieldBlock)}>
                  <label htmlFor={emailId}>Work email</label>
                  <input
                    id={emailId}
                    name="email"
                    className={classNames("input", actionErrors.email ? styles.inputError : undefined)}
                    type="email"
                    placeholder="you@company.com"
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={pending}
                    aria-invalid={Boolean(actionErrors.email)}
                    aria-describedby={actionErrors.email ? emailErrorId : undefined}
                  />
                  {actionErrors.email ? (
                    <p className={styles.error} id={emailErrorId} role="alert">
                      <span className={styles.errorIcon}>
                        <AlertGlyph />
                      </span>
                      {actionErrors.email}
                    </p>
                  ) : null}
                </div>

                <div className={classNames("field", styles.fieldBlock)}>
                  <label htmlFor={passwordId}>Password</label>
                  <div className={styles.passwordWrap}>
                    <input
                      id={passwordId}
                      name="password"
                      className={classNames(
                        "input",
                        actionErrors.password ? styles.inputError : undefined,
                      )}
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters"
                      autoComplete={tabMode === "create" ? "new-password" : "current-password"}
                      disabled={pending}
                      aria-invalid={Boolean(actionErrors.password)}
                      aria-describedby={
                        actionErrors.password ? `${passwordHintId} ${passwordErrorId}` : passwordHintId
                      }
                    />
                    <button
                      type="button"
                      className={styles.reveal}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((current) => !current)}
                      disabled={pending}
                    >
                      <EyeGlyph open={showPassword} />
                    </button>
                  </div>
                  <p className="field-hint" id={passwordHintId}>
                    8 characters minimum.
                  </p>
                  {actionErrors.password ? (
                    <p className={styles.error} id={passwordErrorId} role="alert">
                      <span className={styles.errorIcon}>
                        <AlertGlyph />
                      </span>
                      {actionErrors.password}
                    </p>
                  ) : null}
                </div>

                {tabMode === "create" ? (
                  <fieldset className={styles.roles}>
                    <legend>I am joining as</legend>
                    <div className={styles.options}>
                      <label className={styles.option}>
                        <input
                          type="radio"
                          name={`${tabMode}-role`}
                          value="developer"
                          checked={role === "developer"}
                          onChange={() => setRole("developer")}
                          className="cg-visually-hidden"
                          disabled={pending}
                        />
                        <span className={styles.optionTitle}>Developer</span>
                        <span className={styles.optionMeta}>Consume the API</span>
                      </label>
                      <label className={styles.option}>
                        <input
                          type="radio"
                          name={`${tabMode}-role`}
                          value="publisher"
                          checked={role === "publisher"}
                          onChange={() => setRole("publisher")}
                          className="cg-visually-hidden"
                          disabled={pending}
                        />
                        <span className={styles.optionTitle}>Publisher</span>
                        <span className={styles.optionMeta}>Earn USDC</span>
                      </label>
                    </div>
                  </fieldset>
                ) : null}

                <button
                  type="submit"
                  className={classNames("btn", "btn-solid", styles.submit)}
                  disabled={pending}
                >
                  {pending ? copy.pending : copy.submit}
                </button>
              </form>

              <div className={styles.cardFoot}>
                <span className={styles.footRow}>
                  <LockIcon size={13} />
                  Zero data retention by default. SOC 2 Type II certification: target.
                </span>
                <span>Accounts are stored in this workspace&apos;s own database.</span>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={oauthProvider !== null}
        onClose={closeOauth}
        title={oauthProvider ? `Continue with ${oauthProvider}` : "Continue"}
        footer={
          <button type="button" className="btn btn-solid" onClick={closeOauth}>
            Use email instead
          </button>
        }
      >
        <div className="stack">
          <p>
            {oauthProvider ?? "Social"} sign-in is not wired in this build. No OAuth handshake or
            wallet signature happens here.
          </p>
          <p>Sign in with the email form, or create an account with any address you control.</p>
        </div>
      </Modal>
    </>
  );
}
