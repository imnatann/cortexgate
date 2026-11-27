# CortexGate build contract

> Superseded for visual values by `CONSOLE_SPEC.md`. This file keeps the product brief, the
> non-negotiables, and the page ownership map; tokens, radii, and theme names live in the spec.

Single source of truth for every page agent. The visual spec is the prompt pack at
`/Users/macbook/Downloads/cortexgate_complete_google_stitch_prompt_pack_landing_full_web_app.md`.
This file fixes the shared system, component API, and quality gates so parallel work stays coherent.

## Product and direction

CortexGate is a pay-as-you-go multi-LLM gateway and pooled inference marketplace. Buyers route
through one endpoint; publishers contribute capacity and earn per token. No subscriptions.

Reading this as: institutional developer-infrastructure marketplace for technical buyers, in a
monochrome Swiss-tech visual language. Dials: **ENERGY 2 / RHYTHM 2 / MOTION 2**. One cinematic
moment (the 3D hero), disciplined product motion everywhere else.

Identity motif: the hexagonal gate mark (outer arch, inner chevron, three stacked layers) and
hairline-ruled "ledger" rows. Data is always monospaced and tabular; prose is Inter.

## Non-negotiables

- No em dash character anywhere. Use commas, colons, periods, or parentheses.
- No buzzwords: AI-powered, seamless, revolutionary, cutting-edge, next-generation, powerful,
  effortless, ultimate, unlock the future.
- No fabricated testimonials, customer logos, or invented certifications presented as achieved.
  Compliance badges are labeled "target" where relevant. Footer carries one honest line:
  "Concept interface. Metrics are simulated."
- No dead controls. Every button, tab, toggle, link, form, and filter does something visible.
- No external images, icon packs, chart libraries, or animation libraries. SVG and CSS only,
  except `three` for the hero.
- Arrows (`→`, `↗`) only where a control navigates to another route, at most one per view.
- Glass blur on the navbar only. One glow maximum per view. No scroll-reveal animations.
- Daylight is the default theme; the Graphite dark theme must be complete and usable. The toggle
  works on every page and persists in `localStorage` key `cg-theme`.
- Keyboard: skip link, visible focus, Escape closes dialogs/menus, tabs follow the WAI-ARIA tabs
  pattern, toggles use `role="switch"` or native checkboxes.
- Contrast: body text >= 4.5:1, large text >= 3:1 in both themes. Muted token is tuned for AA,
  not the raw hex from the brief.
- Responsive: 1440, 1024, 768, 390. No horizontal page overflow. Tables scroll inside their card.
- Every page has `lang`, a unique `<title>`, one `<h1>`, header/nav, main landmark, footer.

## Tokens (defined in `app/globals.css`)

Obsidian (default):
`--bg #050507`, `--bg-subtle #09090d`, `--surface #0d0d12`, `--surface-hover #121218`,
`--code #08080c`, `--border rgba(255,255,255,.085)`, `--border-strong rgba(255,255,255,.20)`,
`--fg #ffffff`, `--fg-secondary #a1a8b5`, `--fg-muted #7f8796`, `--cta-bg #ffffff`,
`--cta-fg #050507`.

Paper (light): `--bg #f4f3ef`, `--bg-subtle #ecebe5`, `--surface #fbfaf7`,
`--surface-hover #e6e4dc`, `--code #efeee9`, `--border rgba(0,0,0,.10)`,
`--border-strong rgba(0,0,0,.28)`, `--fg #0b0b0d`, `--fg-secondary #3d434d`,
`--fg-muted #565c67`, `--cta-bg #0b0b0d`, `--cta-fg #f7f6f2`.

Type: Inter (`--font-sans`) for UI and display; JetBrains Mono (`--font-mono`) for data,
eyebrows, code, hashes, timestamps. Display tracking `-0.035em`; eyebrow 11px uppercase,
0.14em tracking. Never set a whole heading in mono.

Radius: none. Every corner on the site is square, including panels, buttons, inputs, chips, badges,
switches and status dots. Grid: 1280px max container, 24px gutters, 12-column layout.

## Component API (foundation, do not reimplement)

```
components/brand/Logo.tsx        <Logo size={28} wordmark={false} />
components/site/SiteHeader.tsx   <SiteHeader active="/models" />   (client)
components/site/SiteFooter.tsx   <SiteFooter />
components/console/ConsoleShell.tsx
  <ConsoleShell active="/dashboard" title="Gateway overview" eyebrow="CONSOLE" actions={...}>
    ...page content...
  </ConsoleShell>
components/ui/ThemeSwitcher.tsx  <ThemeSwitcher align="end" />   (five themes)
components/ui/Tabs.tsx           <Tabs items={[{id,label}]} value onChange ariaLabel />
components/ui/Toggle.tsx         <Toggle checked onChange label description? />
components/ui/CopyButton.tsx     <CopyButton value label="Copy ID" />
components/ui/Modal.tsx          <Modal open onClose title>{children}</Modal>
components/ui/Sparkline.tsx      <Sparkline points={number[]} ariaLabel height? />
components/ui/AreaChart.tsx      <AreaChart series={[{name,points,dashed?}]} labels height />
components/ui/BarChart.tsx       <BarChart bars={[{label,value}]} ariaLabel height />
components/ui/InlineNotice.tsx   <InlineNotice tone="info|success|warn" title>{text}</InlineNotice>
components/hero/HeroStage.tsx    <HeroStage>{overlay copy}</HeroStage>  (client)
```

Hero: `HeroStage` renders the canvas, telemetry HUD, cinema controls, and children above the
canvas. A "Warp Surge" button anywhere calls
`window.dispatchEvent(new CustomEvent("cg:warp"))`. Reduced motion starts paused on a static
frame and hides streak overlays.

Global classes in `app/globals.css`: `.container .section .section-head .eyebrow .h1 .h2 .h3
.lede .btn .btn-solid .btn-outline .btn-ghost .pill .card .panel .table .mono .muted .row
.stack .divider .field .input .select .range .badge .dot .status-dot .metric .skip-link .grid-12`.
Page-specific layout lives in that page's own CSS module or page CSS file. Do not edit
`globals.css` from a page task.

## Data (`lib/data.ts`, `lib/format.ts`)

Shared typed fixtures: `models`, `combos`, `traces`, `ledger`, `nodes`, `pops`, `providers`,
`faqs`, `keyRows`, `docsNav`, `playgroundPresets`, `statusRegions`. Every page reads from here so
numbers agree across pages. Formatters: `usd`, `compactTokens`, `ms`, `pct`. Do not invent a
second model list inside a page.

## Routes and ownership

| Route | Page | Notes |
|---|---|---|
| `/` | landing | 7 sections per prompt pack, hero + live console + bento + credits |
| `/auth` | split auth | OAuth shows demo notice, email validates |
| `/dashboard` | console overview | KPIs, chart tabs, combos, traces |
| `/models` | orderbook | search/filter/sort, row select updates inspector |
| `/playground` | arena | simulated streaming, settings, trace drawer |
| `/combos` | studio | select combo, editable fallback chain, policy controls |
| `/keys` | keys | generate, rotate, revoke, spend caps |
| `/logs` | traces | filters, waterfall inspector, CSV export |
| `/wallet` | credits | amount/rail, yield estimate, deposit simulation, ledger |
| `/publisher` | supply | earnings chart, payout settings, node table |
| `/docs` | docs | 3-column, code tabs, simulated live response |
| `/status` | status | PoP uptime, pool health, retention attestation |
| `/terms` `/privacy` `/refund-policy` | legal | concise real copy for this product |

Nav mapping: Playground `/playground`, Routing `/combos`, Models `/models`,
Credits & Pool `/#credits` (landing section) or `/wallet` in console, Security `/status`,
FAQ `/#faq`, Docs `/docs`, Status `/status`.

## Page quality bar

- Above the fold answers: what is sold, for whom, one concrete fact, one primary action.
- Section rhythm varies: split, full-bleed table, editorial band, bento only where the prompt
  pack asks for it. No repeated centered-title + card grid for every section.
- Interactive states: hover, active, focus, disabled, empty, loading, error, success.
- Tables: sticky header inside scroll container, right-aligned numerics, tabular-nums.
- Charts: real SVG from `lib/data.ts`, axes/labels in mono, accessible name, hover readout.
- Copy: short declarative sentences, specific nouns, no filler. Numbers carry units.
- Demo behavior: simulated actions say "Simulated" once in context, never pretend to hit a backend.

## Verification

Agents edit only. Do not run build, lint, tests, or formatters. The orchestrator runs
`npm run build`, `npx tsc --noEmit`, browser screenshots at 1440 and 390, console-error checks,
and a link audit after each phase.
