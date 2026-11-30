/**
 * Static geographic, mesh-topology, and zero-retention pipeline metadata for `/status`.
 * Numeric operational metrics (p99, uptime, machines, TTFT, provider health) are always
 * read from `getConsoleData()` and `loadProviderSettings()` on the server.
 */

export type PopRegionGroup = "apac" | "americas" | "europe" | "me";

export interface PopPeerLink {
  to: string;
  rtt: number;
}

export interface PopGeoMeta {
  code: string;
  group: PopRegionGroup;
  coords: readonly [number, number];
  /** Offset [dx, dy] in SVG viewport units so nearby PoP tags never overlap. */
  labelOffset: readonly [number, number];
  peers: readonly PopPeerLink[];
}

export const POP_GEO_META: Record<string, PopGeoMeta> = {
  "SGP-01": {
    code: "SGP-01",
    group: "apac",
    coords: [103.8198, 1.3521],
    labelOffset: [0, 19],
    peers: [
      { to: "TYO-01", rtt: 68 },
      { to: "FRA-01", rtt: 148 },
      { to: "SFO-01", rtt: 164 },
      { to: "BOM-01", rtt: 56 },
      { to: "SYD-01", rtt: 92 },
    ],
  },
  "TYO-01": {
    code: "TYO-01",
    group: "apac",
    coords: [139.6917, 35.6895],
    labelOffset: [0, -14],
    peers: [
      { to: "SGP-01", rtt: 68 },
      { to: "SFO-01", rtt: 108 },
      { to: "SYD-01", rtt: 112 },
      { to: "LAX-01", rtt: 114 },
    ],
  },
  "SYD-01": {
    code: "SYD-01",
    group: "apac",
    coords: [151.2093, -33.8688],
    labelOffset: [0, 19],
    peers: [
      { to: "SGP-01", rtt: 92 },
      { to: "TYO-01", rtt: 112 },
      { to: "LAX-01", rtt: 138 },
    ],
  },
  "BOM-01": {
    code: "BOM-01",
    group: "apac",
    coords: [72.8777, 19.076],
    labelOffset: [0, 19],
    peers: [
      { to: "SGP-01", rtt: 56 },
      { to: "DXB-01", rtt: 34 },
      { to: "FRA-01", rtt: 114 },
    ],
  },
  "DXB-01": {
    code: "DXB-01",
    group: "me",
    coords: [55.2708, 25.2048],
    labelOffset: [0, -14],
    peers: [
      { to: "BOM-01", rtt: 34 },
      { to: "FRA-01", rtt: 89 },
      { to: "LON-01", rtt: 102 },
    ],
  },
  "FRA-01": {
    code: "FRA-01",
    group: "europe",
    coords: [8.6821, 50.1109],
    labelOffset: [32, 16],
    peers: [
      { to: "AMS-01", rtt: 9 },
      { to: "LON-01", rtt: 14 },
      { to: "IAD-02", rtt: 86 },
      { to: "DXB-01", rtt: 89 },
      { to: "SGP-01", rtt: 148 },
    ],
  },
  "AMS-01": {
    code: "AMS-01",
    group: "europe",
    coords: [4.9041, 52.3676],
    labelOffset: [10, -15],
    peers: [
      { to: "LON-01", rtt: 7 },
      { to: "FRA-01", rtt: 9 },
      { to: "IAD-02", rtt: 82 },
    ],
  },
  "LON-01": {
    code: "LON-01",
    group: "europe",
    coords: [-0.1276, 51.5072],
    labelOffset: [-34, -10],
    peers: [
      { to: "AMS-01", rtt: 7 },
      { to: "FRA-01", rtt: 14 },
      { to: "IAD-02", rtt: 76 },
      { to: "GRU-01", rtt: 168 },
    ],
  },
  "IAD-02": {
    code: "IAD-02",
    group: "americas",
    coords: [-77.4874, 39.0438],
    labelOffset: [24, -14],
    peers: [
      { to: "LON-01", rtt: 76 },
      { to: "FRA-01", rtt: 86 },
      { to: "SFO-01", rtt: 64 },
      { to: "LAX-01", rtt: 59 },
      { to: "GRU-01", rtt: 112 },
    ],
  },
  "SFO-01": {
    code: "SFO-01",
    group: "americas",
    coords: [-122.4167, 37.7833],
    labelOffset: [-34, -15],
    peers: [
      { to: "LAX-01", rtt: 11 },
      { to: "IAD-02", rtt: 64 },
      { to: "TYO-01", rtt: 108 },
      { to: "SGP-01", rtt: 164 },
    ],
  },
  "LAX-01": {
    code: "LAX-01",
    group: "americas",
    coords: [-118.2437, 34.0522],
    labelOffset: [-26, 19],
    peers: [
      { to: "SFO-01", rtt: 11 },
      { to: "IAD-02", rtt: 59 },
      { to: "TYO-01", rtt: 114 },
      { to: "SYD-01", rtt: 138 },
    ],
  },
  "GRU-01": {
    code: "GRU-01",
    group: "americas",
    coords: [-46.6333, -23.5505],
    labelOffset: [0, 19],
    peers: [
      { to: "IAD-02", rtt: 112 },
      { to: "LON-01", rtt: 168 },
    ],
  },
};

export const POP_DISPLAY_ORDER = [
  "SGP-01",
  "TYO-01",
  "SYD-01",
  "BOM-01",
  "DXB-01",
  "FRA-01",
  "AMS-01",
  "LON-01",
  "IAD-02",
  "SFO-01",
  "LAX-01",
  "GRU-01",
] as const;

export const REGION_GROUPS: Array<{ id: "all" | PopRegionGroup; label: string }> = [
  { id: "all", label: "All Regions" },
  { id: "americas", label: "Americas" },
  { id: "europe", label: "Europe" },
  { id: "apac", label: "Asia-Pacific" },
  { id: "me", label: "Middle East" },
];

export interface PipelineStageInfo {
  id: string;
  num: string;
  name: string;
  tag: string;
  short: string;
  title: string;
  desc: string;
  invariant: string;
}

export const PIPELINE_STAGES: PipelineStageInfo[] = [
  {
    id: "tls",
    num: "01",
    name: "TLS 1.3 Ingress",
    tag: "ECDHE",
    short: "Edge termination",
    title: "TLS 1.3 Ingress · Ephemeral Key Exchange",
    desc: "Client connections terminate at the nearest anycast PoP over TLS 1.3 with forward-secret ECDHE session keys. No plaintext ever crosses internal transit.",
    invariant: "Session keys rotate per handshake; zero plaintext disk spill at ingress.",
  },
  {
    id: "proxy",
    num: "02",
    name: "Edge Proxy",
    tag: "RUST RAM",
    short: "Stateless policy",
    title: "Edge Proxy · Stateless Policy Engine",
    desc: "mlock()-pinned Rust worker validates spend caps, redacts PII, and resolves combo fallback chains strictly inside volatile page frames.",
    invariant: "No request log body, no message queue persistence, no swap paging.",
  },
  {
    id: "pool",
    num: "03",
    name: "Pool Server",
    tag: "DIRECT SSE",
    short: "Single request",
    title: "Pool Server · Direct Streaming Passthrough",
    desc: "Chunks stream directly to the selected publisher node over persistent HTTP/2. Zero intermediate replay buffers or shared queues hold tokens.",
    invariant: "One token chunk in transit at a time; accounting runs on atomic counters only.",
  },
  {
    id: "zero",
    num: "04",
    name: "Memory Zeroing",
    tag: "0x00 WIPE",
    short: "On stream close",
    title: "Memory Zeroing · Deterministic Buffer Scrub",
    desc: "The instant the SSE stream closes or aborts, the Rust Drop handler explicitly overwrites every prompt and completion page in RAM with 0x00 bytes before free().",
    invariant: "Confirmed 0 bytes retained; swap disabled host-wide across edge workers.",
  },
];

export const WHITEPAPER_SECTIONS = [
  {
    id: "wp-1",
    title: "1. mlock() Volatile Arena Isolation",
    body: "Every Rust edge proxy worker runs in a swap-disabled container (vm.swappiness=0) and invokes mlockall(MCL_CURRENT | MCL_FUTURE) on boot. Request structs use explicit zeroize::Zeroize Drop guards guaranteeing every heap page holding headers, prompt tokens, or SSE stream chunks is overwritten with 0x00 before deallocation.",
  },
  {
    id: "wp-2",
    title: "2. Runtime SHA-256 Attestation Loop",
    body: "Once every 60 seconds, an independent watchdog reads /proc/self/maps text segments, seccomp filter policy hashes, and environment flag digests across all 12 PoPs. Any divergence immediately drops the non-compliant node out of BGP Anycast rotation and updates this public ledger.",
  },
  {
    id: "wp-3",
    title: "3. Publisher Separation & Accounting",
    body: "Upstream capacity publishers receive raw model requests over TLS 1.3 HTTP/2 without caller API keys, billing identities, or IP headers. CortexGate reconciles pooled billing solely via ephemeral monotonic token counters.",
  },
];
