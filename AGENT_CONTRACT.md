# Page agent contract

Read this before writing any page. It is the exact API of the shared foundation that already
exists and builds green. Do not modify foundation files.

## Shared imports

```tsx
import ConsoleShell from "@/components/console/ConsoleShell";             // default export
import { SiteHeader } from "@/components/site/SiteHeader";               // named
import { SiteFooter } from "@/components/site/SiteFooter";               // named
import { HeroStage } from "@/components/hero/HeroStage";                 // named, client
import { Logo } from "@/components/brand/Logo";                          // named
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";           // named, client
import { Drawer } from "@/components/ui/Drawer";                         // named, client
import { SearchDialog } from "@/components/ui/SearchDialog";             // named, client
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import CopyButton from "@/components/ui/CopyButton";
import Modal from "@/components/ui/Modal";
import InlineNotice from "@/components/ui/InlineNotice";
import Sparkline from "@/components/ui/charts/Sparkline";
import AreaChart from "@/components/ui/charts/AreaChart";
import BarChart from "@/components/ui/charts/BarChart";
import { RouteIcon, KeyIcon, /* ... */ } from "@/components/ui/icons";
import { usd, compactTokens, ms, pct, shortHash, classNames } from "@/lib/format";
import { models, combos, traces, /* ... */ } from "@/lib/data";
```

Exact prop signatures:

- `ConsoleShell({ active, title, eyebrow?, breadcrumb?, actions?, children })`; `active` is the
  route path, `actions` a ReactNode rendered in the page header right slot. Default export.
  It already renders sidebar, topbar (search, edge badge, range select, theme, avatar) and
  `main id="main"`. Put page content inside `children` only; do not render another header.
- `Tabs({ items: {id,label}[], value, onChange, ariaLabel, size?, className? })`; each tab is
  `tab-<id>` pointing at `panel-<id>`, so render `<div role="tabpanel" id={`panel-${id}`}
  aria-labelledby={`tab-${id}`}>`.
- `Toggle({ checked, onChange, label, description?, disabled? })`; `onChange` receives the boolean.
- `CopyButton({ value, label?, variant?: "outline" | "ghost" })`.
- `Modal({ open, onClose, title, children })`; `Drawer({ open, onClose, title, subtitle?, footer?, width?, children })`.
- `InlineNotice({ tone?: "info" | "success" | "warn", title, children })`.
- `Sparkline({ points, ariaLabel, height? })`.
- `AreaChart({ series: {name,points,dashed?}[], labels, height?, ariaLabel?, formatValue?, showLegend? })`.
- `BarChart({ bars: {label,value}[], ariaLabel, height?, formatValue? })`.
- `HeroStage({ children })`: 100svh canvas hero; children render over the canvas in the lower
  third. Warp from anywhere with
  `window.dispatchEvent(new CustomEvent("cg:warp"))`.
- `Logo({ size?, wordmark? })`, `ThemeSwitcher({ className?, align? })`, `SiteHeader({ active? })`,
  `SiteFooter()`.

Icons available: RouteIcon, KeyIcon, LedgerIcon, ShieldIcon, GlobeIcon, TerminalIcon, LayersIcon,
CopyIcon, SearchIcon, SunIcon, MoonIcon, CloseIcon, MenuIcon, CheckIcon, ChevronDownIcon,
PauseIcon, PlayIcon, RefreshIcon, WalletIcon, GaugeIcon, LockIcon, ServerIcon, CodeIcon.

## Data exports (`@/lib/data`)

`models`, `modelById`, `avgDiscountPct`, `providers`, `totalPoolNodes`, `combos`, `traces`,
`balanceUsd`, `starterGrantUsd`, `monthlyPlanUsd`, `spend30dUsd`, `savedLifetimeUsd`,
`savedLifetimePct`, `claudeTokensUnlocked`, `ledger`, `nodes`, `publisherKpi`, `pops`,
`edgeBadge`, `statusHeadline`, `statusRegions`, `policyRows`, `traceWaterfall`, `keyRows`,
`keysSpendTotal`, `docsNav`, `docsSurfaces`, `playgroundPresets`, `faqs`, `hourlyLabels`,
`tokenSeries`, `revenueSeries`, `latencySeries`, `publisherEarnings`, `dashboardKpi`.

Read the file for exact field names before using a type; never invent a parallel fixture when a
field already exists. If a page needs one extra derived number, compute it from these values
inside the page.

## Global classes (`app/globals.css`)

Visual values (tokens, radii, type scale, shell, primitives) are specified in `CONSOLE_SPEC.md`.
That file wins over this one wherever they disagree.

Layout: `.container` (1280 max, 24px gutters), `.section` (vertical rhythm), `.section-head`
(title block), `.grid-12` (12-col grid; children set `grid-column`), `.split` (2-col),
`.row` (flex row, wrap), `.stack` (vertical stack), `.hairline`, `.divider`.

Type: `.h1`, `.h2`, `.h3`, `.lede`, `.eyebrow` (mono uppercase kicker), `.mono`, `.muted`, `.num`
(right-aligned tabular numerals).

Controls: `.btn` + `.btn-solid` (solid, primary), `.btn-outline` (hairline), `.btn-ghost`
(text), `.pill` (chip), `.badge`, `.dot`, `.status-dot` (pulsing), `.input`, `.select`, `.range`,
`.field` (label + control + hint), `.metric` (label + big number).

Surfaces: `.card` (16px, hairline), `.panel` (11px inner), `.table-wrap` + `.table`
(sticky header, hover row, `.num` cells right aligned).

Other: `.skip-link`, `.cg-visually-hidden`.

Page-specific CSS goes in `app/<route>/<name>.module.css` or a plain CSS file imported by that
page. Never edit `app/globals.css`.

## Non-negotiables

- No em dash character anywhere, in code or copy.
- No buzzwords (seamless, revolutionary, cutting-edge, AI-powered, next-generation, powerful,
  effortless, unlock). No fabricated testimonials, logos, or achieved certifications.
- No dead controls: every button, tab, toggle, filter, select, and form does something visible.
- Simulated backend behavior is labeled once, in context, as simulated. No fake network calls.
- Keyboard: visible focus, Escape closes overlays, ARIA correct, 44px targets.
- No horizontal page overflow at 390px. Wide tables scroll inside `.table-wrap`.
- Responsive at 1440, 1024, 768, 390. Mobile first for tables: collapse to cards or scroll.
- Daylight and Graphite themes both work: only use CSS variables, never a hard-coded hex in page CSS
  except inside an SVG chart fill that reads a variable.
- One `<h1>` per page. Unique `metadata` title per route.
- Use `next/link` for navigation, `next/image` is unnecessary (no bitmaps).
- Client components need `"use client"`; keep server components server where possible.
