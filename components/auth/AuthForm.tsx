"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { signIn, signOut, signUp } from "@/app/auth/actions";
import styles from "@/app/auth/auth.module.css";
import { Logo } from "@/components/brand/Logo";
import Modal from "@/components/ui/Modal";
import type { FieldErrors, SessionRole } from "@/lib/auth";
import { starterGrantUsd } from "@/lib/data";

type AuthMode = "create" | "signin";
type ProviderModal = "GitHub" | "Google" | "Wallet" | null;

const DEMO_ACCOUNTS: Array<{
  role: SessionRole;
  badge: string;
  label: string;
  email: string;
  password: string;
}> = [
  {
    role: "admin",
    badge: "ADMIN",
    label: "Platform Admin",
    email: "admin@cortexgate.ai",
    password: "cortexgate-admin",
  },
  {
    role: "user",
    badge: "USER",
    label: "Workspace Demo",
    email: "demo@cortexgate.ai",
    password: "cortexgate-demo",
  },
];

export default function AuthForm({
  next,
  signInConfigured = true,
  initialMode = "create",
  currentUser = null,
}: {
  next: string;
  signInConfigured?: boolean;
  initialMode?: AuthMode;
  currentUser?: { email: string; role: SessionRole } | null;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fillNotice, setFillNotice] = useState<string>("");
  const [oauthProvider, setOauthProvider] = useState<ProviderModal>(null);

  const [signUpErrors, signUpAction, signUpPending] = useActionState<
    FieldErrors | null,
    FormData
  >(signUp, null);
  const [signInErrors, signInAction, signInPending] = useActionState<
    FieldErrors | null,
    FormData
  >(signIn, null);

  const emailId = useId();
  const passwordId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();

  const errors = mode === "create" ? signUpErrors : signInErrors;
  const action = mode === "create" ? signUpAction : signInAction;
  const pending = mode === "create" ? signUpPending : signInPending;

  function fillDemoAccount(account: (typeof DEMO_ACCOUNTS)[number]) {
    setMode("signin");
    setEmail(account.email);
    setPassword(account.password);
    setFillNotice(`Filled ${account.label} (${account.email}). Click Sign in to continue.`);
  }

  return (
    <>
      <section className={`cg-card ${styles.card}`} aria-labelledby="auth-card-title">
        <div className={styles.cardHead}>
          <Logo size={20} wordmark />
          <span className={styles.grantBadge}>${starterGrantUsd} starter credit</span>
        </div>

        <div className={styles.titleGroup}>
          <h1 id="auth-card-title" className={styles.title}>
            Sign in or claim ${starterGrantUsd} free credit
          </h1>
          <p className={styles.subtitle}>
            No credit card required. Instant access to pooled routing and studio.
          </p>
        </div>

        {currentUser ? (
          <div className={styles.sessionBanner} role="status">
            <div className={styles.sessionInfo}>
              <span className={styles.sessionLabel}>Active session</span>
              <span className={styles.sessionEmail}>{currentUser.email}</span>
              <span className={styles.roleChip} data-role={currentUser.role}>
                {currentUser.role === "admin" ? "ADMIN" : "USER"}
              </span>
            </div>
            <div className={styles.sessionActions}>
              <Link className="btn btn-outline" href="/dashboard">
                Open console
              </Link>
              {currentUser.role === "admin" ? (
                <Link className="btn btn-outline" href="/admin">
                  Control Tower
                </Link>
              ) : null}
              <form action={signOut}>
                <button type="submit" className="btn btn-ghost">
                  Sign out
                </button>
              </form>
            </div>
          </div>
        ) : null}

        {next ? (
          <div className={styles.nextBanner} role="status">
            <span>After authenticating you will continue to</span>
            <span className={styles.nextPath}>{next}</span>
          </div>
        ) : null}

        {!signInConfigured ? (
          <p role="status" className={styles.secretNotice}>
            Set <code className="mono">CORTEXGATE_SESSION_SECRET</code> (or{" "}
            <code className="mono">CORTEXGATE_SECRET</code>) in <code className="mono">.env</code>{" "}
            to enable session signing.
          </p>
        ) : null}

        <div className={styles.modeSwitch} role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "create"}
            className={`${styles.modeBtn} ${mode === "create" ? styles.modeBtnActive : ""}`}
            onClick={() => {
              setMode("create");
              setFillNotice("");
            }}
          >
            Create account
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signin"}
            className={`${styles.modeBtn} ${mode === "signin" ? styles.modeBtnActive : ""}`}
            onClick={() => setMode("signin")}
          >
            Sign in
          </button>
        </div>

        {mode === "signin" ? (
          <div className={styles.demoCard} aria-label="Demo credentials">
            <div className={styles.demoHead}>
              <span className={styles.demoTitle}>Demo credentials</span>
              <span className={styles.demoHint}>1-click fill</span>
            </div>
            <div className={styles.demoList}>
              {DEMO_ACCOUNTS.map((account) => (
                <div key={account.role} className={styles.demoRow}>
                  <div className={styles.demoMeta}>
                    <div className={styles.demoTop}>
                      <span className={styles.roleChip} data-role={account.role}>
                        {account.badge}
                      </span>
                      <span className={styles.demoName}>{account.label}</span>
                    </div>
                    <p className={styles.demoCreds}>
                      <span>{account.email}</span>
                      <span aria-hidden="true">/</span>
                      <span>{account.password}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-outline ${styles.demoBtn}`}
                    aria-label={`Fill ${account.label} credentials`}
                    onClick={() => fillDemoAccount(account)}
                  >
                    Fill {account.role === "admin" ? "Admin" : "User"}
                  </button>
                </div>
              ))}
            </div>
            {fillNotice ? (
              <p className={styles.fillNotice} role="status" aria-live="polite">
                {fillNotice}
              </p>
            ) : null}
          </div>
        ) : null}

        <form className={styles.form} action={action} noValidate>
          <input type="hidden" name="next" value={next} />

          <div className="field">
            <label htmlFor={emailId}>Work Email</label>
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
              placeholder="dev@company.com"
              className="input"
              aria-invalid={Boolean(errors?.email)}
              aria-describedby={errors?.email ? emailErrorId : undefined}
            />
            {errors?.email ? (
              <p id={emailErrorId} role="alert" className={styles.fieldError}>
                {errors.email}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor={passwordId}>Password</label>
            <input
              id={passwordId}
              name="password"
              type="password"
              autoComplete={mode === "create" ? "new-password" : "current-password"}
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              placeholder="Min. 8 characters"
              className="input"
              aria-invalid={Boolean(errors?.password)}
              aria-describedby={errors?.password ? passwordErrorId : undefined}
            />
            {errors?.password ? (
              <p id={passwordErrorId} role="alert" className={styles.fieldError}>
                {errors.password}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={pending || !signInConfigured}
            className={`btn btn-solid ${styles.submitBtn}`}
          >
            {pending
              ? mode === "create"
                ? "Creating workspace..."
                : "Signing in..."
              : mode === "create"
                ? `Claim $${starterGrantUsd} & Open Console →`
                : "Sign in & Open Console →"}
          </button>
        </form>

        <div className={styles.separator} aria-hidden="true">
          <div className={styles.separatorLine} />
          <span className={styles.separatorLabel}>or continue with</span>
        </div>

        <div className={styles.oauthGrid}>
          <button
            type="button"
            className={styles.oauthBtn}
            onClick={() => setOauthProvider("GitHub")}
          >
            GitHub
          </button>
          <button
            type="button"
            className={styles.oauthBtn}
            onClick={() => setOauthProvider("Google")}
          >
            Google
          </button>
          <button
            type="button"
            className={styles.oauthBtn}
            onClick={() => setOauthProvider("Wallet")}
          >
            Connect Wallet
          </button>
        </div>

        <p className={styles.legalNote}>
          By continuing you agree to the <Link href="/terms">Terms of Service</Link> and{" "}
          <Link href="/privacy">Zero-Log Privacy Policy</Link>.
        </p>
      </section>

      <Modal
        open={oauthProvider !== null}
        onClose={() => setOauthProvider(null)}
        title={`${oauthProvider ?? "SSO"} sign-in is disabled in local demo`}
        width={440}
        footer={
          <button type="button" className="btn btn-solid" onClick={() => setOauthProvider(null)}>
            Use email & password
          </button>
        }
      >
        <div className={styles.modalCopy}>
          <p>
            External {oauthProvider} OAuth and wallet signature adapters require live client
            credentials. In this environment, email and password authentication creates a real
            signed session cookie backed by PostgreSQL.
          </p>
          <p>
            Enter any work email and an 8+ character password under <strong>Create account</strong>{" "}
            to open your console immediately.
          </p>
        </div>
      </Modal>
    </>
  );
}
