export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading page">
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "2px",
          zIndex: 9999,
          background:
            "linear-gradient(90deg, transparent 0%, var(--accent-blue) 45%, var(--accent-sky, #419be0) 70%, transparent 100%)",
          backgroundSize: "200% 100%",
          animation: "cg-load-bar 1.1s linear infinite",
        }}
      />
      <style>{`
        @keyframes cg-load-bar {
          0% { background-position: 100% 0; }
          100% { background-position: -100% 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes cg-load-bar {
            0%, 100% { background-position: 0% 0; }
          }
        }
      `}</style>
      <span className="cg-visually-hidden">Loading page...</span>
    </div>
  );
}
