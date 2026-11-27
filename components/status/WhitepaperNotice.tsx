"use client";

import { useState } from "react";
import InlineNotice from "@/components/ui/InlineNotice";
import styles from "@/app/status/status.module.css";

export default function WhitepaperNotice() {
  const [shown, setShown] = useState(false);

  return (
    <div className={styles.whitepaper}>
      <button
        type="button"
        className="btn btn-solid"
        aria-expanded={shown}
        onClick={() => setShown((current) => !current)}
      >
        {shown ? "Hide notice" : "Download whitepaper"}
      </button>

      {shown ? (
        <div className={styles.whitepaperNotice}>
          <InlineNotice tone="info" title="Download preview">
            This concept build ships no PDF. The retention diagram, attestation hash, and
            compliance targets on this page are the same material the whitepaper would cover.
          </InlineNotice>
        </div>
      ) : null}
    </div>
  );
}
