"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import InlineNotice from "@/components/ui/InlineNotice";
import { CloseIcon } from "@/components/ui/icons";
import styles from "@/app/dashboard/dashboard.module.css";

export default function DeniedAdminNotice() {
  const [dismissed, setDismissed] = useState(false);
  const router = useRouter();

  if (dismissed) return null;

  function handleDismiss() {
    setDismissed(true);
    router.replace("/dashboard", { scroll: false });
  }

  return (
    <div className={styles.deniedWrap} role="alert">
      <InlineNotice tone="warn" title="Admin role required" className={styles.deniedNotice}>
        <span>
          Routes <code className="mono">/admin</code>, <code className="mono">/providers</code>, and{" "}
          <code className="mono">/publisher</code> require an Admin account. Sign in with an Admin
          credential to manage platform infrastructure.
        </span>
      </InlineNotice>
      <button
        type="button"
        className={styles.deniedClose}
        aria-label="Dismiss admin access notice"
        onClick={handleDismiss}
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
