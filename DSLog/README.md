# DSLog

**Design System Change tracker.** Know what changed.

[Install from Figma Community](https://www.figma.com/community/plugin/1706827369859131527) · [Report an issue](https://github.com/prabhu-cg/Figma-plugins/issues/new?labels=dslog)

DSLog is a free, local-first Figma plugin for tracking changes to Design
System components and design tokens. It requires no AI, no backend, no
authentication, no paid service, no external API, no telemetry, no
analytics, no network access, no subscription, and no account creation.
Everything runs locally inside Figma.

DSLog does not read Figma's native Version History. It maintains its own
lightweight snapshots ("baselines") of the components and variables you
choose to track, diffs the current state of your file against a baseline,
classifies what changed, and helps you turn that into a release with a
human-written changelog.

## Workflow

1. **Track** — choose which components (by selection, current page, or the
   whole document) and which variable collections to track.
2. **Create a baseline** — DSLog scans the tracked components/tokens and
   stores a normalized snapshot (`v1.0.0`, for example).
3. Keep working in Figma as normal.
4. **Scan for changes** — DSLog re-scans the tracked set and diffs it
   against the current baseline.
5. **Review changes** — each change is classified (Added / Changed /
   Removed, with a severity and a deterministic breaking / potentially
   breaking / non-breaking / informational verdict — never a confidence
   score) and can be annotated with a review note, a migration note, a
   review state (unreviewed / reviewed / accepted / rejected), or a manual
   classification override. A possible rename (same component/token key or
   structural shape under a new id) is flagged for confirmation rather than
   silently merged. Review decisions, notes and rename confirmations carry
   across re-scans and into the release; a decision is only reset (and the
   change marked "Updated since review") when the change itself came back with
   different values.
6. **Create a release** — bundles the current change set into a named
   version, generates a baseline for the new state, and produces a
   Markdown + JSON changelog.
7. **Export** — copy the changelog to your clipboard or the raw
   Markdown/JSON text.
8. **Browse History** — release-by-release change history, per-component
   and per-token timelines (including across confirmed renames), and token
   alias dependency chains. Components, variants, properties, and tokens
   can be marked deprecated with a replacement and migration note.
9. **Build the impact index** (optional, explicit) — an opt-in,
   document-wide scan that finds every instance of every tracked
   component, so the History views can show real instance counts,
   "potentially affected" screens, dependent components, and — for
   tokens — how many components and instances sit downstream of an alias
   chain. Never runs automatically; only on request.
10. **Plan a release** — the Releases page shows a recommended semantic
    version (major/minor/patch, based on what actually changed — never
    applied without your approval), a release-readiness checklist
    (only an invalid/duplicate version blocks creation; everything else is
    an informational warning), and the migration actions the release would
    need to document.
   Keyboard shortcuts on the Changes page (arrows, A accept, R reject, V
   reviewed, Z undo, N next unreviewed) always work; their on-screen hints are
   hidden by default and can be shown with the **Shortcuts** toggle in the
   page header (remembered between sessions).
11. **Manage deprecations and compare releases** — a dedicated Deprecations
    tab (History page) shows every deprecated item with its status, and a
    Compare tab diffs any two releases directly — reusing the same diff
    engine a regular scan uses, against snapshots that are already kept
    forever, so nothing new is scanned.

## Where your data is stored

A DSLog project is saved inside the Figma file it describes. Anyone who opens
that file with DSLog sees its baselines, releases, review and migration notes,
and settings. Nothing leaves Figma.

- **Upgrading from 1.0.0:** baseline and release records used to be kept on
  your own machine. Open each file you track once, on the machine where you
  created its baselines, to move them into the file.
- **Working together:** two people running DSLog on the same file at the same
  time are not merged; the last save wins.

## Tech stack

- TypeScript (strict), React, Vite
- `@figma/plugin-typings`, `documentAccess: "dynamic-page"`, async Figma
  APIs throughout (`getNodeByIdAsync`, `getLocalVariablesAsync`,
  `loadAllPagesAsync`, etc.)
- No UI framework beyond React, no CSS framework — hand-written CSS using
  the DSLog brand palette
- No runtime dependencies beyond `react` / `react-dom`
- Vitest for unit tests

## Project layout

```
src/
├── plugin/           # runs in Figma's plugin sandbox (no DOM)
│   ├── scanner/       # discovers + reads components, variables & instances from the Figma API
│   ├── snapshot/       # pure normalization of raw Figma data → typed snapshots
│   ├── diff/           # deterministic snapshot-to-snapshot diffing
│   ├── classifier/      # assigns category / severity / breaking confidence
│   ├── storage/         # document plugin-data persistence (+ reads old clientStorage records)
│   ├── export/          # Markdown / JSON changelog generation
│   ├── handlers/        # one module per kind of UI message (scan, release, review, ...)
│   └── main.ts          # shows the UI and routes messages to handlers/
├── ui/                # runs in the plugin iframe (React)
│   ├── pages/            # Overview, Track, Changes, Releases, History, Settings
│   │   └── history/      # one file per History tab (Releases, Components/Tokens, Deprecations, Compare)
│   │   ├── changes/      # Changes page parts: view hook, filter bar, list, bulk/undo bars
│   │   └── releases/     # Releases page parts: draft hook, create/past tabs, footer, cards
│   ├── components/
│   ├── state/            # postMessage bridge + React context
│   └── styles/
└── shared/            # types, brand constants, storage schema validators
```

See `docs/architecture.md` for a deeper walkthrough and `docs/storage-schema.md`
for exactly what gets persisted and where.

## Building

```sh
npm install
npm run build
```

This produces `dist/code.js` (the plugin sandbox bundle) and `dist/ui.html`
(a single self-contained HTML file with the UI, its JS, and its CSS inlined
— required because Figma plugin UIs cannot load external network
resources). `manifest.json` already points at both.

Other scripts:

```sh
npm run typecheck   # tsc --noEmit
npm run test        # vitest run (unit tests, see tests/)
npm run dev         # vite build --watch (plugin sandbox bundle only)
```

## Loading the plugin in Figma

1. Run `npm run build`.
2. In the Figma desktop app: **Plugins → Development → Import plugin from
   manifest…**
3. Select `manifest.json` at the repository root.
4. Run **DSLog** from Plugins → Development.

After editing source, re-run `npm run build` and re-run the plugin in
Figma (Figma does not hot-reload plugin code).

To see errors and save timings, open **Plugins → Development → Open console**.
Failures are logged there with a stack (`[DSLog] "scan" failed: …`), and each
save that wrote something logs `[DSLog] saved N of M parts …`.

### Figma's plugin sandbox is not Node or a browser

`dist/code.js` runs in a restricted JS engine. Anything it lacks only fails when
called, as a bare `not a function`, so it can pass every test and still break in
Figma. `npm run build` therefore scans the bundle (`scripts/verify-sandbox-globals.mjs`)
and fails on known-missing globals (`TextEncoder`, `fetch`, `structuredClone`, …) and
methods (`Promise.prototype.finally`, `Promise.allSettled`, `console.debug` and the other
non-basic console methods, ES2019+ array/string helpers). Add to its lists when a new
gap turns up.

## Testing

`npm run test` runs the Vitest suite (`tests/`), covering:

- snapshot normalization (components + tokens) and its deterministic
  hashing
- the diff engine (component add/remove/rename, variant/property
  add/remove, structural changes, token add/remove/rename/mode/alias/value
  changes)
- change classification against the rules in the product spec
- changelog (Markdown + JSON) generation and `include` filtering
- storage chunking and corruption/malformed-data recovery
- schema validation and migration (including the V1 -> V2 `reviewed` ->
  `reviewState` migration on load)
- three fixture datasets (`fixtures/small-ds.json`, `medium-ds.json`,
  `large-ds.json`, at 50/250/1000 components and 500/1000/2000 tokens) that
  exercise normalization and diffing at the scales called out in the
  product spec's performance requirements
- rename detection (component/token key and structural-signature matching)
  and its confirm/dismiss flow through `handlers/review.ts`
- deprecation and bulk review-state updates through `handlers/`
- review logic for the Changes page (filters, keyboard shortcuts, auto-advance, undo grouping),
  entity history reconstruction across releases and rename chains, token
  alias dependency-chain resolution, and the global search index
- end-to-end integration tests (`tests/helpers/fakeFigma.ts`) that load the
  real plugin message handlers (`main.ts` → `handlers/`) against a simulated `figma` global for the
  baseline → scan → release flow, deprecation, rename confirmation,
  review-state updates, and the document-wide impact-index build
- sandbox compatibility (saving, scanning and deprecating with newer built-ins removed), and an unreadable baseline snapshot
  being flagged and never overwritten
- message queue and storage concurrency (overlapping saves, rollback isolation, coalesced background saves),
  part-wise storage (what a save skips and rewrites, migration from the original layout, failures), and
  change-set pruning
- UI tests (`tests/ui/`, jsdom + React Testing Library): the Changes, Releases and Overview pages, search
  combobox, tabs, nav, banners, the shortcut-hints toggle, the clipboard fallback, and the theme / dismiss-once hooks, rendered with the real
  `ProjectProvider` against a mocked `bridge` and a small fake plugin that answers review and release
  messages. A test file opts in with a `// @vitest-environment jsdom` docblock; the rest stay on node
- the instance scanner (per-component counts, "potentially affected"
  container names, and "component contains component" edges found via
  ancestor-chain walking) and the dependency graph / token-impact
  utilities built on top of it
- semantic version recommendation, release validation, and the migration
  report, and release comparison — including an end-to-end integration
  test that asserts comparing two releases never persists a new changeSet
  (it's a read-only report, not a scan)

## Non-goals (V1)

No AI, cloud database, login, analytics, telemetry, subscriptions,
payments, GitHub/Storybook/Slack integration, automatic publishing, Figma
Version History access, or automatic modification of components/variables.
DSLog is read-only with respect to your Design System assets.

## License

MIT. See [LICENSE](LICENSE). The bundled Manrope font is under the SIL Open Font License 1.1
(`src/ui/assets/fonts/MANROPE-OFL-LICENSE.txt`).
