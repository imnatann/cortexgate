/*
  CortexGate mark: hexagonal outer arch, inner chevron, three stacked isometric
  layers. Drawn on a 32 unit grid with a 1.5 unit stroke so it holds its shape
  from 20px in the header up to 64px in section headings.
*/

export function Logo({ size = 28, wordmark = false }: { size?: number; wordmark?: boolean }) {
  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="cg-logo-mark"
      {...(wordmark
        ? { "aria-hidden": true as const, focusable: "false" as const }
        : { role: "img" as const, "aria-label": "CortexGate" })}
    >
      <path d="M5 27.2V13.6L16 4.2l11 9.4v13.6" />
      <path d="M11.2 16.6 16 12l4.8 4.6" />
      <path d="M10 19.9 16 17.8l6 2.1-6 2.1-6-2.1Z" opacity="0.9" />
      <path d="M10 22.3 16 20.2l6 2.1-6 2.1-6-2.1Z" opacity="0.62" />
      <path d="M10 24.7 16 22.6l6 2.1-6 2.1-6-2.1Z" opacity="0.38" />
    </svg>
  );

  if (!wordmark) {
    return mark;
  }

  return (
    <span className="cg-logo">
      {mark}
      <span className="cg-logo-word">CortexGate</span>
    </span>
  );
}
