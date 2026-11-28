# CortexGate theme system: authoritative token contract

Six themes, one semantic token layer. Every visual value comes from a CSS custom property
declared on `:root` and overridden per `[data-theme="<id>"]`. Components never carry raw hex.

Theme ids: `aurora`, `daylight`, `archival`, `graphite`, `quant`, `sovereign`.
Scheme attribute: `<html data-theme="<id>" data-scheme="light|dark">`, kept in sync by the bootstrap
script and the switcher. Light: aurora, daylight, archival. Dark: graphite, quant, sovereign.
`aurora` is the default.

Storage key: `cortexgate_theme`. The legacy key `cg-theme` is retired.

## Token names (canonical, exactly these)

Surfaces: `--bg-canvas --bg-surface --bg-elevated --bg-recessed --bg-hover --bg-active`
Borders: `--border-subtle --border-default --border-strong`
Ink: `--ink-primary --ink-secondary --ink-muted --ink-inverse`
Accent: `--accent-primary --accent-primary-hover --accent-ink --accent-tint --accent-border
--accent-text --accent-text-hover`
Status, four groups `ok | info | warn | err` each with `--status-<group>-ink`, `-bg`, `-border`
Data viz: `--chart-line-primary --chart-area-top --chart-area-bottom --chart-line-secondary
--chart-grid`
Syntax: `--syntax-keyword --syntax-string --syntax-func --syntax-number --syntax-comment`
Chrome: `--overlay-scrim --overlay-blur --header-bg --shadow-pop --scrollbar-thumb
--scrollbar-thumb-hover --selection-bg --selection-fg --focus`

`--accent-text` is accent-as-text on canvas or surface (links, active nav label, code keywords).
`--accent-ink` is the ink printed on `--accent-primary` (button labels).

## Palettes

Values are the brief's calibrated hexes. Three deviations are mandatory for WCAG AA and are the
only allowed differences:

1. `--ink-muted` is adjusted where the brief's value falls below 4.5:1 on `--bg-surface` or on
   `--bg-recessed` (the table header and code well):
   daylight `#616B7C` (5.38 surface, 4.84 recessed), archival `#6A6255` (5.67 / 4.75),
   graphite `#8494A9` (5.81 / 6.06), quant `#9A9184` (5.86 / 6.08), sovereign `#849A93` (5.88 / 6.14).
2. graphite `--accent-ink` is `#0D0F12` (5.22 on `#3B82F6`) instead of white (3.68).
3. Dark status `-bg` values are the brief's translucent tints pre-composited over their surface,
   so borders and nested tints stay predictable.
4. aurora `--accent-text` is `#B84A1E`, not the palette's `#E06B38`, which measures 3.32:1 on
   `--bg-surface` — under AA for the body-size text `--accent-text` paints (nav current page, inline
   links, eyebrow labels). `#B84A1E` keeps the coral hue at 5.20:1 surface / 4.81:1 recessed.
   `--accent-text-hover` moves with it to `#9C3F19`.

### aurora
```
--bg-canvas #FDFDFB  --bg-surface #FFFFFF  --bg-elevated #FFFFFF  --bg-recessed #F7F6F3
--bg-hover #F3F1EC   --bg-active #ECE9E2
--border-subtle #EEECE7  --border-default #E6E4DF  --border-strong #CFCBC2
--ink-primary #141413    --ink-secondary #4B4945  --ink-muted #66645F    --ink-inverse #FFFFFF
--accent-primary #141413 --accent-primary-hover #2B2A28 --accent-ink #FFFFFF
--accent-text #B84A1E    --accent-text-hover #9C3F19
```
The only light theme with a near-black `--accent-primary`: buttons are ink, and colour lives in
`--accent-text` and the hero mesh. Ink on primary measures 18.43:1.

### daylight
```
--bg-canvas #F6F7F9  --bg-surface #FFFFFF  --bg-elevated #FFFFFF  --bg-recessed #F1F3F6
--bg-hover #F2F4F7   --bg-active #E9EDF3
--border-subtle #EAECF0 --border-default #DFE3EA --border-strong #C7CEDB
--ink-primary #0F172A --ink-secondary #475467 --ink-muted #616B7C --ink-inverse #FFFFFF
--accent-primary #1D4ED8 --accent-primary-hover #1E40AF --accent-ink #FFFFFF
--accent-tint #EFF6FF --accent-border #BFD3FE --accent-text #1D4ED8 --accent-text-hover #1E3A8A
ok  #047857 / #ECFDF5 / #A7F3D0
info #0369A1 / #F0F9FF / #BAE6FD
warn #B45309 / #FFFBEB / #FDE68A
err  #BE123C / #FFF1F2 / #FECDD3
--chart-line-primary #1D4ED8 --chart-area-top rgba(29,78,216,0.16) --chart-area-bottom rgba(29,78,216,0.01)
--chart-line-secondary #667085 --chart-grid #EAECF0
--syntax-keyword #1D4ED8 --syntax-string #047857 --syntax-func #0E7490 --syntax-number #B45309
--syntax-comment #616B7C
--overlay-scrim rgba(15,23,42,0.35) --overlay-blur 4px
--header-bg rgba(246,247,249,0.88) --shadow-pop 0 16px 40px -16px rgba(15,23,42,0.28)
--scrollbar-thumb rgba(15,23,42,0.2) --scrollbar-thumb-hover rgba(15,23,42,0.34)
--selection-bg #1D4ED8 --selection-fg #FFFFFF --focus #1D4ED8
```

### archival
```
--bg-canvas #F3EFE6  --bg-surface #FAF8F3  --bg-elevated #FFFDF9  --bg-recessed #EAE4D7
--bg-hover #EFE9DC   --bg-active #E5DED0
--border-subtle #E3DCCE --border-default #D6CEBD --border-strong #BEB4A0
--ink-primary #1B1917 --ink-secondary #554F47 --ink-muted #6A6255 --ink-inverse #FAF8F3
--accent-primary #C23B22 --accent-primary-hover #A6301A --accent-ink #FAF8F3
--accent-tint rgba(194,59,34,0.09) --accent-border rgba(194,59,34,0.35)
--accent-text #C23B22 --accent-text-hover #A6301A
ok  #166534 / #E8F3EC / #BBD9C6
info #1D4E89 / #E8F0F8 / #C3D6E9
warn #9A5B06 / #F7EEDB / #E7D3AE
err  #881337 / #F7E6EC / #E3C3CF
--chart-line-primary #C23B22 --chart-area-top rgba(194,59,34,0.10) --chart-area-bottom rgba(194,59,34,0.01)
--chart-line-secondary #7C7469 --chart-grid #E3DCCE
--syntax-keyword #A6301A --syntax-string #166534 --syntax-func #1D4E89 --syntax-number #8A5304
--syntax-comment #665E51
--overlay-scrim rgba(27,25,23,0.35) --overlay-blur 4px
--header-bg rgba(243,239,230,0.9) --shadow-pop 0 16px 40px -18px rgba(27,25,23,0.3)
--scrollbar-thumb rgba(27,25,23,0.22) --scrollbar-thumb-hover rgba(27,25,23,0.36)
--selection-bg #C23B22 --selection-fg #FAF8F3 --focus #C23B22
```

### graphite
```
--bg-canvas #0D0F12  --bg-surface #14171C  --bg-elevated #1B1F27  --bg-recessed #101216
--bg-hover #1B1F27   --bg-active #232833
--border-subtle #1E232C --border-default #262C36 --border-strong #37404F
--ink-primary #F1F5F9 --ink-secondary #94A3B8 --ink-muted #8494A9 --ink-inverse #0D0F12
--accent-primary #3B82F6 --accent-primary-hover #60A5FA --accent-ink #0D0F12
--accent-tint rgba(59,130,246,0.12) --accent-border rgba(59,130,246,0.45)
--accent-text #3B82F6 --accent-text-hover #60A5FA
ok  #34D399 / #0D2A24 / rgba(52,211,153,0.34)
info #38BDF8 / #0B2434 / rgba(56,189,248,0.34)
warn #FBBF24 / #2A1F0B / rgba(251,191,36,0.34)
err  #FB7185 / #2C1218 / rgba(251,113,133,0.34)
--chart-line-primary #3B82F6 --chart-area-top rgba(59,130,246,0.22) --chart-area-bottom rgba(59,130,246,0.02)
--chart-line-secondary #94A3B8 --chart-grid #262C36
--syntax-keyword #7AA7F8 --syntax-string #34D399 --syntax-func #38BDF8 --syntax-number #FBBF24
--syntax-comment #8494A9
--overlay-scrim rgba(0,0,0,0.65) --overlay-blur 4px
--header-bg rgba(13,15,18,0.88) --shadow-pop 0 20px 48px -20px rgba(0,0,0,0.7)
--scrollbar-thumb rgba(241,245,249,0.18) --scrollbar-thumb-hover rgba(241,245,249,0.3)
--selection-bg #3B82F6 --selection-fg #0D0F12 --focus #3B82F6
```

### quant
```
--bg-canvas #100F0D  --bg-surface #171512  --bg-elevated #201D18  --bg-recessed #12110E
--bg-hover #201D18   --bg-active #282419
--border-subtle #24211C --border-default #2E2A23 --border-strong #423C32
--ink-primary #F3EFE6 --ink-secondary #A89F91 --ink-muted #9A9184 --ink-inverse #100F0D
--accent-primary #E59A1A --accent-primary-hover #F0AD35 --accent-ink #100F0D
--accent-tint rgba(229,154,26,0.12) --accent-border rgba(229,154,26,0.45)
--accent-text #E59A1A --accent-text-hover #F0AD35
ok  #4ADE80 / #14251A / rgba(74,222,128,0.34)
info #67B8DE / #14232A / rgba(103,184,222,0.34)
warn #FB923C / #2A1D12 / rgba(251,146,60,0.45)
err  #F87171 / #2A1517 / rgba(248,113,113,0.34)
--chart-line-primary #E59A1A --chart-area-top rgba(229,154,26,0.20) --chart-area-bottom rgba(229,154,26,0.02)
--chart-line-secondary #8A8175 --chart-grid #2E2A23
--syntax-keyword #F0AD35 --syntax-string #4ADE80 --syntax-func #67B8DE --syntax-number #FB923C
--syntax-comment #8A8175
--overlay-scrim rgba(0,0,0,0.65) --overlay-blur 4px
--header-bg rgba(16,15,13,0.9) --shadow-pop 0 20px 48px -20px rgba(0,0,0,0.75)
--scrollbar-thumb rgba(243,239,230,0.18) --scrollbar-thumb-hover rgba(243,239,230,0.3)
--selection-bg #E59A1A --selection-fg #100F0D --focus #E59A1A
```

### sovereign
```
--bg-canvas #0B1210  --bg-surface #111B18  --bg-elevated #182622  --bg-recessed #0E1614
--bg-hover #182622   --bg-active #1E2E29
--border-subtle #1B2B26 --border-default #233630 --border-strong #334E46
--ink-primary #EBF2EF --ink-secondary #95AAA3 --ink-muted #849A93 --ink-inverse #0B1210
--accent-primary #CFA861 --accent-primary-hover #DEC082 --accent-ink #0B1210
--accent-tint rgba(207,168,97,0.13) --accent-border rgba(207,168,97,0.42)
--accent-text #CFA861 --accent-text-hover #DEC082
ok  #34D399 / #10241F / rgba(52,211,153,0.32)
info #38BDF8 / #0E222C / rgba(56,189,248,0.32)
warn #F59E0B / #2A2110 / rgba(245,158,11,0.4)
err  #FB7185 / #2A1619 / rgba(251,113,133,0.32)
--chart-line-primary #CFA861 --chart-area-top rgba(207,168,97,0.20) --chart-area-bottom rgba(207,168,97,0.02)
--chart-line-secondary #7A8F88 --chart-grid #233630
--syntax-keyword #DEC082 --syntax-string #34D399 --syntax-func #38BDF8 --syntax-number #F59E0B
--syntax-comment #7A8F88
--overlay-scrim rgba(0,0,0,0.65) --overlay-blur 4px
--header-bg rgba(11,18,16,0.9) --shadow-pop 0 20px 48px -20px rgba(0,0,0,0.72)
--scrollbar-thumb rgba(235,242,239,0.18) --scrollbar-thumb-hover rgba(235,242,239,0.3)
--selection-bg #CFA861 --selection-fg #0B1210 --focus #CFA861
```

## Compatibility aliases (defined once on `:root`, never per theme)

97 existing declarations use the previous names. Keep them working by aliasing, so no page CSS
needs a rewrite:

```
--bg: var(--bg-canvas)              --bg-subtle: var(--bg-recessed)
--surface: var(--bg-surface)        --surface-hover: var(--bg-hover)
--surface-sunken: var(--bg-recessed) --code: var(--bg-recessed)
--border: var(--border-default)     --border-strong: var(--border-strong)
--fg: var(--ink-primary)            --fg-secondary: var(--ink-secondary)
--fg-muted: var(--ink-muted)
--accent: var(--accent-primary)     --accent-hover: var(--accent-primary-hover)
--accent-fg: var(--accent-ink)      --accent-soft: var(--accent-tint)
--cta-bg: var(--accent-primary)     --cta-fg: var(--accent-ink)   --cta-hover: var(--accent-primary-hover)
--success-bg: var(--status-ok-bg)   --success-fg: var(--status-ok-ink)
--info-bg: var(--status-info-bg)    --info-fg: var(--status-info-ink)
--warn-bg: var(--status-warn-bg)    --warn-fg: var(--status-warn-ink)
--danger-bg: var(--status-err-bg)   --danger-fg: var(--status-err-ink)
--focus: var(--accent-primary)      --scrim: var(--overlay-scrim)
```

`--accent-ink` no longer means accent-as-text. Accent-as-text is `--accent-text`; page CSS already
uses that name. `--accent-ink` is only the ink on accent surfaces.

## Registry (`lib/themes.ts`)

```ts
export type ThemeId = "aurora" | "daylight" | "archival" | "graphite" | "quant" | "sovereign";
export type ThemeScheme = "light" | "dark";
export interface ThemeDefinition {
  id: ThemeId;
  name: string;          // "Aurora Paper" | "Daylight" | "Archival Paper" | "Graphite" | "Quant Terminal" | "Sovereign Pine"
  subtitle: string;      // "Luminous halftone" | "Corporate standard" | "Warm editorial" | "Neutral dark" | "Trading desk" | "Pine & brass"
  scheme: ThemeScheme;
  swatch: { canvas: string; surface: string; accent: string }; // preview chips only
}
export const THEMES: ThemeDefinition[];
export const THEME_STORAGE_KEY = "cortexgate_theme";
export const DEFAULT_THEME: ThemeId = "aurora";
export function isThemeId(value: unknown): value is ThemeId;
export function themeById(id: ThemeId): ThemeDefinition;
export const LIGHT_THEMES: ThemeDefinition[];
export const DARK_THEMES: ThemeDefinition[];
```

Swatch values: aurora `#FDFDFB #FFFFFF #E06B38`; daylight `#F6F7F9 #FFFFFF #1D4ED8`;
archival `#F3EFE6 #FAF8F3 #C23B22`; graphite `#0D0F12 #14171C #3B82F6`;
quant `#100F0D #171512 #E59A1A`; sovereign `#0B1210 #111B18 #CFA861`.
The aurora swatch chip keeps `#E06B38` because chips are decoration, not text.

## Switcher contract

```tsx
// components/ui/ThemeSwitcher.tsx, named export
export function ThemeSwitcher({ className, align = "end" }: { className?: string; align?: "start" | "end" })
```

- Trigger: 30px tall, square corners, hairline border, current theme name (13px) plus a 12px split
  swatch dot (left half `--bg-surface`, right half `--accent-primary`, 1px `--border-strong` ring).
- Popover: 248px, square corners, `--bg-elevated` surface, `--border-default`, `--shadow-pop`, two
  groups with 11px uppercase overlines (`Light themes`, `Dark themes`).
- Row 40px: 22x16 bordered swatch with three chips (canvas, surface, accent from `THEMES`),
  name 13px medium, subtitle 11px muted, checkmark on the active row.
- Behavior: click selects and closes; Escape closes and restores focus; ArrowUp/Down move the
  active option, Enter selects; outside click closes; `⌘⇧T` / `Ctrl+Shift+T` cycles to the next
  theme in `THEMES` order from anywhere on the page.
- Persistence: `localStorage[cortexgate_theme]`, and it writes both `data-theme` and `data-scheme`
  on `<html>`.
- Server render must match the first client render: read the DOM attribute in an effect, never
  during render.

## Bootstrap (layout.tsx)

Inline script in `<head>`, before any body paint, that validates the stored id against the ids in
`THEMES`, sets `data-theme` and `data-scheme` on `document.documentElement`, and falls back to
`DEFAULT_THEME`. The server-rendered `<html data-theme>` reads the same constant, so the two cannot
disagree.
No flash of the wrong palette. Also keep `color-scheme` correct per theme.

## Motion

Theme switches animate `background-color`, `border-color`, `color` over 150ms on surface
containers only (body, cards, panels, sidebar, header, footer, overlays, popover). Never on SVG
chart geometry, scroll containers, or table rows. `prefers-reduced-motion: reduce` removes the
transition.

## Forbidden

Neon or cyberpunk accents, magenta or electric cyan themes, matrix green, glow halos on dark
themes, gradient text, pastel washed-out text, and any theme where the brand accent is
indistinguishable from a status colour.
