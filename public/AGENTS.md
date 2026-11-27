# AGENTS.md

CortexGate is a marketing and documentation site for a pay-as-you-go multi-LLM gateway. It is a
Next.js App Router project (React 19, TypeScript strict) with no backend: every figure on the site
comes from a local fixture module.

## Themes and tokens

Five themes: Daylight (default), Archival Paper, Graphite, Quant Terminal, Sovereign. Theme ids and
schemes live in `lib/themes.ts`. Semantic design tokens are declared once in `app/globals.css`, with
per-theme overrides under `:root[data-theme="<id>"]`. Only token values change between themes;
component rules never do. Never hardcode a color, radius, or spacing value in a component, and never
add a second token layer.

## Data rule

Every number, model row, price, trace, and surface flag shown in the UI is a fixture in
`lib/data.ts`. Pages import from there. Do not invent figures inside a component, and do not fetch
live data. If a page needs a new value, add it to the fixture module first.

## Run

```
npm install
npm run dev        # http://localhost:3000
npm run build
npm run typecheck
```

## Before writing a page

Read `AGENT_CONTRACT.md` for the exact props of the shared components (ConsoleShell, SiteHeader,
SiteFooter, HeroStage, Tabs, CopyButton, charts, icons, format helpers). It is the API of the
existing foundation, and foundation files are not to be modified.

Read `CONSOLE_SPEC.md` for console layout, navigation, and density rules.

Read `THEME_SPEC.md` for the token contract, contrast floors, and theme behavior.

## Conventions

- Path alias `@/` points at the project root.
- Metadata is built with `pageMetadata` from `lib/seo.ts`; canonical and Open Graph URLs derive from
  `SITE_URL`.
- Structured data is a single `@graph` in `app/layout.tsx`; reference entities by `@id`
  (`/#organization`, `/#website`) instead of redeclaring them.
- No em dash characters in user-facing copy.
- Do not add dependencies for something a few lines can do.
