/*
  CortexGate mark: geometric hexagonal arch with inner chevron and coral center diamond.
  Matches the Aurora Paper brand SVG across header, hero hub, auth, and console sidebar.
*/

export function Logo({ size = 22, wordmark = false }: { size?: number; wordmark?: boolean }) {
  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      className="cg-logo-mark"
      {...(wordmark
        ? { "aria-hidden": true as const, focusable: "false" as const }
        : { role: "img" as const, "aria-label": "CortexGate" })}
    >
      <path
        d="M14 2.5L24 8.2V17.2L20.8 19V10.1L14 6.2L7.2 10.1V19L4 17.2V8.2L14 2.5Z"
        fill="currentColor"
      />
      <path
        d="M14 9.5L19.2 12.5V16L14 13L8.8 16V12.5L14 9.5Z"
        fill="currentColor"
      />
      <path
        d="M14 15.2L18.2 17.6L14 20.1L9.8 17.6L14 15.2Z"
        fill="var(--accent-coral, #E06B38)"
      />
      <path
        d="M9.8 20.6L14 23.1L18.2 20.6V22.8L14 25.3L9.8 22.8V20.6Z"
        fill="currentColor"
      />
    </svg>
  );

  if (!wordmark) {
    return mark;
  }

  return (
    <span className="cg-logo">
      {mark}
      <span className="cg-logo-word">CORTEXGATE</span>
    </span>
  );
}
