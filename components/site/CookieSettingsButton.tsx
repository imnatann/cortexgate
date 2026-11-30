"use client";

import { openCookieSettings } from "@/components/site/CookieConsent";

export default function CookieSettingsButton({
  className,
  label = "Cookie settings",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => openCookieSettings()}
      style={
        className
          ? undefined
          : {
              background: "none",
              border: 0,
              padding: 0,
              color: "inherit",
              font: "inherit",
              cursor: "pointer",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            }
      }
    >
      {label}
    </button>
  );
}
