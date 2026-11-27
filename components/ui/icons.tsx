import type { SVGProps } from "react";

type IconProps = {
  size?: number;
  className?: string;
} & Omit<SVGProps<SVGSVGElement>, "width" | "height" | "className">;

function Svg({ size = 16, className, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

/* Route: a signal leaving one node and landing on another. */
export function RouteIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="5" cy="6" r="2.2" />
      <circle cx="19" cy="18" r="2.2" />
      <path d="M7.2 6H14a3 3 0 0 1 3 3v6.8" />
      <path d="M9 6h5" opacity="0.45" />
    </Svg>
  );
}

/* Key: barrel, shaft, two cuts. */
export function KeyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="7.5" cy="12" r="3.5" />
      <path d="M11 12h9" />
      <path d="M16 12v3" />
      <path d="M19 12v2.2" />
    </Svg>
  );
}

/* Ledger: ruled rows, the product's data motif. */
export function LedgerIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 9.5h16" />
      <path d="M4 14.5h16" />
      <path d="M10 9.5V20" />
    </Svg>
  );
}

/* Shield: guardrail, used for retention and policy. */
export function ShieldIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5 19 6v6.2c0 4-2.9 6.9-7 8.3-4.1-1.4-7-4.3-7-8.3V6l7-2.5Z" />
      <path d="M9.2 12.1l2 2 3.6-3.9" />
    </Svg>
  );
}

/* Globe: edge regions and PoPs. */
export function GlobeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c2.4 2.4 3.6 5.3 3.6 8.5S14.4 18.1 12 20.5c-2.4-2.4-3.6-5.3-3.6-8.5S9.6 5.9 12 3.5Z" />
    </Svg>
  );
}

/* Terminal: a prompt caret, used for the playground and docs. */
export function TerminalIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M7.5 10l2.4 2.2-2.4 2.2" />
      <path d="M12.5 14.6h4" />
    </Svg>
  );
}

/* Layers: stacked capacity, the publisher side of the pool. */
export function LayersIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5 20.5 8 12 12.5 3.5 8 12 3.5Z" />
      <path d="M3.5 12.4 12 16.9l8.5-4.5" />
      <path d="M3.5 16.6 12 21.1l8.5-4.5" />
    </Svg>
  );
}

/* Copy: two offset sheets. */
export function CopyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M15 6.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h.5" />
    </Svg>
  );
}

/* Search: lens over a ruled line, matching the ledger motif. */
export function SearchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="M15.5 15.5 20 20" />
      <path d="M7.8 9.4h6" opacity="0.5" />
    </Svg>
  );
}

/* Sun: circle with eight short rays, geometric rather than rounded. */
export function SunIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4" />
      <path d="M5.5 5.5 7.2 7.2M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" />
    </Svg>
  );
}

/* Moon: crescent built from two arcs. */
export function MoonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19 14.4A7.6 7.6 0 0 1 9.6 5a7.6 7.6 0 1 0 9.4 9.4Z" />
    </Svg>
  );
}

/* Close: two crossing strokes. */
export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

/* Menu: three rules, the ledger row collapsed. */
export function MenuIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Svg>
  );
}

/* Check: confirmation mark. */
export function CheckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 12.5 9.5 17 19 7.5" />
    </Svg>
  );
}

/* Chevron down: disclosure for selects and accordions. */
export function ChevronDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 9.5 12 15.5 18 9.5" />
    </Svg>
  );
}

/* Pause: two bars. */
export function PauseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 5.5v13M15 5.5v13" />
    </Svg>
  );
}

/* Play: single triangle. */
export function PlayIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 5.5 18.5 12 8 18.5V5.5Z" />
    </Svg>
  );
}

/* Refresh: closed loop with an arrow head. */
export function RefreshIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19 12a7 7 0 1 1-2.3-5.2" />
      <path d="M19.5 4.5v4.2h-4.2" />
    </Svg>
  );
}

/* Wallet: balance and settlement rail. */
export function WalletIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="6" width="17" height="12.5" rx="2" />
      <path d="M3.5 10.5h17" />
      <path d="M16 15h1.5" />
    </Svg>
  );
}

/* Gauge: latency and throughput readings. */
export function GaugeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4-5" />
      <path d="M4 17h2M18 17h2" opacity="0.55" />
    </Svg>
  );
}

/* Lock: spend caps and key custody. */
export function LockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <path d="M12 14v2.5" />
    </Svg>
  );
}

/* Server: a node contributing capacity. */
export function ServerIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="16" height="6.5" rx="1.6" />
      <rect x="4" y="13.5" width="16" height="6.5" rx="1.6" />
      <path d="M7.5 7.2h.01M7.5 16.8h.01" />
    </Svg>
  );
}

/* Code: angle brackets for the SDK surfaces. */
export function CodeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 7.5 4 12l5 4.5" />
      <path d="M15 7.5 20 12l-5 4.5" />
    </Svg>
  );
}
