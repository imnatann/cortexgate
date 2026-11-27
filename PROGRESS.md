# Progress

CortexGate is a concept interface for a pay-as-you-go multi-LLM gateway and pooled inference
marketplace: a Next.js 16 App Router site whose figures are typed fixtures in `lib/data.ts` and
whose interactions are local state. There is no backend and no live model call.

Markdown in this directory is the source of truth. `THEME_SPEC.md` is authoritative for tokens,
`CONSOLE_SPEC.md` for the console shell, `README.md` for routes and structure.

## 2026-11-27

### Build

Built from the Stitch prompt pack
`/Users/macbook/Downloads/cortexgate_complete_google_stitch_prompt_pack_landing_full_web_app.md`,
with the 3D hero ported from
`/Users/macbook/Downloads/cortexgate_anti_slop_3d_multi_llm_exchange (1).html`.

Delivered on Next.js 16.4.6 App Router, React 19.3.1, three.js 0.187.0, TypeScript 5.9, CSS
Modules. The production build prerenders 23 routes: 17 sitemap pages, 5 metadata routes
(`sitemap.xml`, `robots.txt`, `icon.svg`, `opengraph-image`, `twitter-image`), and `/_not-found`.

Pages:

- Landing `/`: 3D warp hero, routing console, architecture bento, credits estimator, FAQ.
- Console: `/dashboard`, `/models`, `/playground`, `/combos`, `/keys`, `/logs`, `/wallet`,
  `/publisher`.
- Public: `/auth`, `/docs`, `/status`, `/about`, `/contact`.
- Legal: `/terms`, `/privacy`, `/refund-policy`.
- `/_not-found`: 404 with routes back into the product.

Design system: five themes (daylight, archival, graphite, quant, sovereign) driven by one token
layer in `app/globals.css`. Selection persists under the storage key `cortexgate_theme`
(`cg-theme` retired). Inter for UI, JetBrains Mono for numbers, ids and prices. Zero radius
throughout. WCAG AA deviations are documented in `THEME_SPEC.md`.

Known limits by design: no backend, no payment rail, no live model calls, no test suite; all
interaction is local state.

### Verification

Verified on 2026-11-27:

- `npx tsc --noEmit` exit 0.
- `npm run build` exit 0, every route static.
- Browser sweep of 5 themes x 17 pages x 4 viewports = 340 cells: 0 horizontal overflow, 0
  duplicate `h1`, 0 leaked border-radius, 0 console errors.
- Document column symmetry at 1440px: `/about` 425/425, `/contact` 200/200, `/terms` 289/289.
- Every page overflow-free down to a 390px viewport.
- 85 screenshots written to `/tmp/ship`; not committed.

### Knowledge graph (retired)

On 2026-11-27 the app architecture was ingested into the local Graphiti graph: 4 episodes, 87
entities, 102 edges in partition `cortexgate`, via `kg.py add --file`. This followed the MCP
`add_memory` path stalling and `add_triplet` failing intermittently with a pydantic `EdgeDuplicate`
error caused by the gateway model spending its token budget on `reasoning_content`. Two manual
defects were repaired by Cypher: a duplicate subject node was merged into `CORTEXGATE`, and manual
edges without episode provenance that duplicated extracted facts were deleted.

The graph phase is retired. The user asked to stop using the knowledge graph and keep everything
in markdown. Actions taken: the `docker compose` stack `cortexgate-kg` was brought down and its
container and network removed, the volumes `cortexgate-kg_neo4j_data` and `cortexgate-kg_neo4j_logs`
were deleted, `cortexgate-embed-api` and Docker Desktop were stopped, and the `cortexgate` MCP
server entry was removed from `/Users/macbook/CORTEXGATE/.omp/mcp.json`. The graph data is gone, so
`docker compose up` in this folder would start an empty database. The app itself keeps running and
needs no container. The shared image `neo4j:5.26-community` was deliberately left in place: the
containers `kg-neo4j` and `shopee-neo4j` from other projects still use it, so removing it would force
a 954 MB re-pull for them. Docker Desktop is stopped; nothing in this repo starts it.

### Docs

`README.md`, `THEME_SPEC.md`, `CONSOLE_SPEC.md`, `DESIGN.md` and `AGENT_CONTRACT.md` describe the
delivered system. Known drift: `CONSOLE_SPEC.md` section 1 still describes two themes and
`cg-theme`; `THEME_SPEC.md` wins.

## Open items

- `CONSOLE_SPEC.md` section 1 is stale (two themes, `cg-theme`).
- Screenshots live only in `/tmp/ship`; nothing is committed.
- There is no automated test suite.
