import type { Metadata } from "next";
import AuthForm from "@/components/auth/AuthForm";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SilkCanvas } from "@/components/ui/SilkCanvas";
import { getCurrentSession } from "@/lib/auth-guard";
import styles from "./auth.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in · CortexGate",
  description:
    "Sign in or create a CortexGate workspace account to manage API keys, combos, and token settlement.",
};

interface AuthPageProps {
  searchParams: Promise<{ next?: string; mode?: string }>;
}

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const [{ next, mode }, session] = await Promise.all([
    searchParams,
    getCurrentSession(),
  ]);
  const signInConfigured = Boolean(
    process.env.CORTEXGATE_SESSION_SECRET || process.env.CORTEXGATE_SECRET,
  );
  const safeDestination = next && /^\/(?!\/)/.test(next) ? next : "";
  const initialMode = mode === "signin" ? "signin" : "create";
  const currentUser = session ? { email: session.email, role: session.role } : null;

  return (
    <>
      <SiteHeader active="/auth" />
      <main id="main" className={`page-header-aura ${styles.auraSection}`}>
        <SilkCanvas />
        <div className={styles.wrap}>
          <div className={styles.routeCrumb}>
            <span>Route /Auth</span>
            <span aria-hidden="true">·</span>
            <span>Session Gateway</span>
          </div>

          <AuthForm
            next={safeDestination}
            signInConfigured={signInConfigured}
            initialMode={initialMode}
            currentUser={currentUser}
          />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
