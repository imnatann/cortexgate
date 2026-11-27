# Institutional Clearinghouse spec (authoritative)

Palette and theme names are owned by `THEME_SPEC.md` (five themes: daylight, archival, graphite,
quant, sovereign). This file owns shell, layout, radii, type scale, and component primitives; where
the two disagree on colour, `THEME_SPEC.md` wins. Route structure, data fixtures, copy rules,
and accessibility rules from `AGENT_CONTRACT.md` still apply.

Goal: a corporate-grade clearinghouse console. Swiss financial ledger precision plus high-density
cloud infrastructure. Engineers and CTOs read throughput, routing health, and token pricing in
under two seconds. No AI-template aesthetics.

## 1. Tokens

Theme attribute lives on `<html data-theme>`. Values: `daylight` (default) and `graphite`.
Storage key `cg-theme`. No other theme names anywhere.

Light (`:root`, Architectural Daylight), `color-scheme: light`:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F6F7F9` | app canvas |
| `--bg-subtle` | `#F9FAFB` | sidebar, recessed wells, table head |
| `--surface` | `#FFFFFF` | panels, tables, inputs |
| `--surface-hover` | `#F2F4F7` | row and control hover |
| `--surface-sunken` | `#F9FAFB` | code wells, inset areas |
| `--code` | `#F9FAFB` | code block background |
| `--border` | `#E4E7EC` | structural hairline |
| `--border-strong` | `#D0D5DD` | hover, emphasis |
| `--fg` | `#0F172A` | primary ink |
| `--fg-secondary` | `#475467` | secondary ink |
| `--fg-muted` | `#616b7c` | meta, overlines (5.4:1 on canvas) |
| `--accent` | `#1D4ED8` | primary CTA, active nav, tab underline, focus ring |
| `--accent-hover` | `#1E40AF` | CTA hover |
| `--accent-fg` | `#FFFFFF` | text on accent |
| `--accent-soft` | `#EFF4FF` | selected nav surface, active tab tint |
| `--cta-bg` / `--cta-fg` / `--cta-hover` | accent / white / accent-hover | compatibility aliases |
| `--success-bg` / `--success-fg` | `#ECFDF5` / `#047857` | healthy, 200 OK, savings |
| `--info-bg` / `--info-fg` | `#F0F9FF` / `#0369A1` | cache hit, routing info |
| `--warn-bg` / `--warn-fg` | `#FFFBEB` / `#B45309` | failover, degraded, >80% cap |
| `--danger-bg` / `--danger-fg` | `#FFF1F2` / `#BE123C` | blocked, error, >95% cap |
| `--focus` | `#1D4ED8` | focus ring |

Dark (`:root[data-theme="graphite"]`), `color-scheme: dark`, never pure black:

| Token | Value |
|---|---|
| `--bg` | `#0D0F12` |
| `--bg-subtle` | `#111419` |
| `--surface` | `#14171C` |
| `--surface-hover` | `#1B1F27` |
| `--surface-sunken` | `#111419` |
| `--code` | `#111419` |
| `--border` | `#242933` |
| `--border-strong` | `#313846` |
| `--fg` | `#F1F5F9` |
| `--fg-secondary` | `#94A3B8` |
| `--fg-muted` | `#8494A9` |
| `--accent` | `#2563EB` (white text passes AA) |
| `--accent-hover` | `#1D4ED8` |
| `--accent-fg` | `#FFFFFF` |
| `--accent-soft` | `#17233A` |
| `--success-bg` / `--success-fg` | `#0C2A22` / `#34D399` |
| `--info-bg` / `--info-fg` | `#0B2434` / `#38BDF8` |
| `--warn-bg` / `--warn-fg` | `#2A1F0B` / `#FBBF24` |
| `--danger-bg` / `--danger-fg` | `#2C1218` / `#FB7185` |
| `--focus` | `#3B82F6` |

Radii: the system is square. `--radius-card`, `--radius-inner`, `--radius-control`, `--radius-tag`
and `--radius-pill` are all declared as `0` and no component sets `border-radius` at all, so every
panel, control, tag, chip, switch, dot and range thumb has a hard corner. A rounded or pill shape
does not exist anywhere on the site.

Layout: `--container: 1480px`, `--gutter: 24px`, `--header-h: 52px`, `--sidebar-w: 228px`.

Motion: 120ms/160ms, no entrance animations, no scroll reveals, no glow.

## 2. Typography

- UI and headings: Inter (`--font-sans`). Data and code: JetBrains Mono (`--font-mono`).
- Page title: 20px, 600, tracking `-0.02em`.
- Section title: 14px, 600.
- Body and primary cell: 13px.
- Meta and table headers: 12px uppercase, tracking `0.05em`, `--fg-muted`.
- Numbers: every KPI, price, percent, latency, timestamp, and axis tick sets
  `font-variant-numeric: tabular-nums`.
- Never set a heading in mono. Never uppercase a sentence longer than a label.

## 3. Global classes (names frozen, styling rewritten)

`.container` (1480 max, 24px gutter), `.section`, `.section-head`, `.eyebrow`, `.h1`, `.h2`, `.h3`,
`.lede`, `.row`, `.stack`, `.divider`, `.hairline`, `.split`, `.metric-row`, `.grid-12`, `.mono`,
`.muted`, `.num`, `.card` (8px, 1px border, white surface, no shadow), `.panel` (6px, sunken),
`.table-wrap`, `.table`, `.field`, `.input`, `.select`, `.range`, `.metric`, `.skip-link`,
`.cg-visually-hidden`.

- `.btn` base: square corners, 13px/500, 32px min height (36px for primary page actions).
  `.btn-solid` = accent background, white text. `.btn-outline` = surface background,
  `--border-strong` border, ink text. `.btn-ghost` = transparent, ink text.
- `.pill` becomes a 4px neutral tag: `--surface-sunken` background, 1px border, 12px uppercase
  mono optional, ink secondary. It must not look like a button.
- `.badge` and `.status-dot` follow the semantic tint pairs above; no solid white or solid black
  chips for status.
- `.table`: header 12px uppercase muted on `--surface-sunken`, rows 44px minimum, 1px bottom
  dividers, hover `--surface-hover`, `.num` right aligned, sticky header.
- Focus ring: 2px `--focus` with 2px offset, everywhere.

## 4. New shared primitives (foundation owns them; pages consume)

```tsx
// components/ui/StatusChip.tsx
<StatusChip tone="success" | "info" | "warn" | "danger" | "neutral" label="200 OK" dot? />

// components/ui/SpendBar.tsx
<SpendBar value={186.42} cap={500} label? />
// fill is accent under 80%, warn 80-95%, danger above 95%; aria progressbar with valuetext

// components/ui/CodeBlock.tsx
<CodeBlock code={string} language="ts" | "python" | "go" | "bash" | "json" filename? />
// deterministic token coloring: keyword, string, comment, number, punctuation, param
// horizontal scroll, mono 12px, square corners, no external highlighter

// components/ui/Drawer.tsx
<Drawer open onClose title subtitle? footer? width? >{children}</Drawer>
// right slide-over, square corners, backdrop blur-xs + 40% scrim, focus trap, Escape, restores focus
```

Unchanged APIs: `Tabs` (restyled to underline with accent active indicator), `Toggle` (slim
switch, accent when on), `CopyButton`, `Modal` (8px, backdrop blur), `InlineNotice` (semantic tint),
`Sparkline`, `AreaChart` (accent area fill, dotted horizontal gridlines, dashed rolling average,
vertical crosshair tooltip), `BarChart`, `Logo`, `SearchDialog`, `ThemeSwitcher`, `Drawer`, icons.

`ConsoleShell` props: `{ active, title, eyebrow?, breadcrumb?, actions?, variant?: "default" |
"workspace", children }`. `variant="workspace"` drops the page header block so a page can fill
`calc(100vh - 52px)` with its own compact toolbar.

Shell: 228px fixed sidebar (collapsible to a 64px icon rail, toggle in the brand row, state in
`localStorage` key `cg-sidebar`), three groups exactly: `CORE` (Overview, Playground, Model
Orderbook, Server Combos), `DEVELOPER` (API Keys, Request Logs, Guardrails), `MARKETPLACE & DOCS`
(Credits Wallet, Publisher Pool, API Docs, Edge Status). Active item: 2px accent left bar plus
`--accent-soft` surface, no white pill. Bottom widget: one line balance plus `+ Top up` link.
Top bar 52px: breadcrumb, compact search (`rounded 6px`), edge PoP with 6px success dot,
range select, theme toggle, account menu. Main content full-bleed inside `--container` with 24px
padding, never a narrow centered column.

## 5. Screen specs

### A. `/dashboard` Gateway overview
- KPI ledger strip: one 4-column container, 1px hairline dividers between columns, no four
  floating cards. Each cell: 12px uppercase label, 20px tabular figure, one inline delta
  (`▲ +24.2% vs yesterday` in success ink; `-77% avg` as a 4px tinted tag).
- Split 65/35: left throughput panel with segmented tabs (Tokens, Spend, TTFT), dotted gridlines,
  accent area fill, dashed rolling average, crosshair tooltip. Right: active combos ledger, one row
  per combo: alias, chain (`Sonnet → GPT-5 → DeepSeek V4`), req/s, cache %, TTFT, all mono aligned.
- Full-width live traces table: inline status filter tabs with counts, stream pause toggle,
  semantic chips, rows open a `Drawer` with the request waterfall, token split, and settlement.

### B. `/playground` Arena
- `variant="workspace"`, height `calc(100vh - 52px)`, no page scroll; panes scroll internally.
- Left rail 280px, own scroll, collapsible sections, pinned session cost footer always visible.
- Toolbar: mode switch, preset select, Clear, Export JSON.
- Two hairline-separated panes, single-line telemetry bar each (model select, TTFT, tok/s, cost,
  Ready chip). Composer spans both panes, `⌘ + Enter` accent CTA.

### C. `/models` Orderbook
- `1fr / 360px` grid, sticky inspector with internal scroll and pinned footer CTA.
- Filter bar, list-price toggle, columns: Model and ID, Liquidity (depth bar plus node count),
  TTFT / Speed, Input / Output per 1M with muted discount tag, Actions. Compact neutral tags only.
- Inspector: name, ID, large tabular pool vs list rate, 2x2 spec grid, depth bars, surfaces,
  `CodeBlock` quick start, pinned `Open in playground`.

### D. `/combos` Studio
- `280px` list plus fluid editor. Selected combo: 2px accent left bar plus `--accent-soft` tint.
- Vertical pipeline rail (2px) with step cards `01 PRIMARY`, `02 FALLBACK 1`, `03 FALLBACK 2`;
  trigger conditions as 4px bordered tags anchored on the rail.
- Policy 2x2 hairline grid, then `CodeBlock` usage with SDK tabs.

### E. `/keys`
- Spend bars per key using `SpendBar` semantics, route tags, retention tag, row actions.
- Generate modal: 460px max, square corners, backdrop blur-xs, grouped checklist with 1px dividers
  and 38px rows, `$` prefix and `USD` suffix on the cap input, ghost Cancel plus accent Create key.

### F. `/logs`, `/wallet`, `/publisher`
- Same shell, tokens, tables, chips. Logs table rows open the waterfall in the right panel; wallet
  keeps the top-up flow; publisher keeps node toggles. Restyle only, no behavior regressions.

### G. Public routes (`/`, `/auth`, `/docs`, `/status`, legal)
- Same tokens, accent, radii, and typography. Marketing pages may keep generous vertical rhythm
  but must use 6px controls and 8px panels, semantic tints for status, and both themes.

## 6. Forbidden

Purple, violet, or cyan gradients; neon glow; drop-shadow halos; decorative glassmorphism; pure
black canvas; solid white or solid black status chips; 16px or larger card radii in the app;
box inside box inside box; emojis in UI; clipped footers or buttons; monochrome unhighlighted code
blocks; numeric columns that are not right aligned or missing tabular numerals; em dashes; entrance
animations or scroll reveals.

## 7. Verification

Agents edit only: no build, typecheck, lint, dev server, or formatter runs. The orchestrator runs
`npx tsc --noEmit`, `npm run build`, a browser pass at 1440/1024/390 in both themes, contrast
measurement, and an interaction smoke of every redesigned control.
