"use client";

import { useEffect, useRef, useState } from "react";

export default function WarpButton() {
  const [fired, setFired] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timer.current !== undefined) window.clearTimeout(timer.current);
    };
  }, []);

  function fire() {
    window.dispatchEvent(new CustomEvent("cg:warp"));
    setFired(true);
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFired(false), 1800);
  }

  return (
    <button
      type="button"
      className="btn btn-outline lp-warp"
      onClick={fire}
      data-fired={fired || undefined}
      aria-label="Warp surge: push the hero visualization into a velocity burst"
    >
      <span>Warp surge</span>
      <span className="lp-warp-charge" aria-hidden="true" />
    </button>
  );
}
