# Changelog

## 0.1.0

First public npm release.

### Fixed

- Keep the Eye and Remove controls in sync with annotation markers, highlights, counts, and feedback while the editor closes.

### Documentation

- Documented how to install Annotect package artifacts into an existing React, Vite, or Next.js app, with contributor setup in a dedicated guide.

### Added

- Added a single `annotect` npm package for development-only React inspection, the local HTTP bridge, and read-only agent access to the latest paired snapshot through `npx annotect mcp`.

- Enabled the live Annotect toolbar on the marketing site, including its isolated sample dashboard, for browser-only inspection, annotation, and feedback export.

- Settings panel isolated inside open Shadow DOM with solid dark/light semantic tokens, context detail selector (`compact`/`standard`/`detailed`), toolbar corner presets and position reset, configurable Inspect shortcuts, per-project validated localStorage persistence, safe JSON import/export, and Reset defaults.
- Drag-to-select area annotations with one numbered marker, a shared comment, and context for each selected element.
- React development inspector with a floating toolbar, element details, and a corner-bracket highlight.
- Bounded DOM ancestor/child hierarchy view (`captureElementHierarchy` and `ElementHierarchyView`) with Parent/Child selection, navigable tree, explicit `Unknown` component fallback, and optional `componentAdapter` support.
- Annotation management panel with total/group/hidden/unresolved counts, grouped member inspection, safe jump-to-element, edit/delete, multi-select bulk delete, undo support, and keyboard row navigation.
- Serializable multi-element annotation store with stable IDs, timestamps, element locators, weak live-element tracking without retaining detached DOM nodes, bulk deletion, and command-based undo/redo wired to the toolbar.
- Versioned, bounded local session persistence (`v1`) scoped by project and tab session ID with TTL expiry, explicit deletion in Settings, v0 migration, secret/DOM stripping, non-guessing stale locator resolution (`Unresolved` / `Partial` UI states), and non-crashing quota/access fallback.
- Multi-element comments with numbered markers and local editing and removal.
- Versioned structured feedback export (`v1`) supporting Markdown, custom templates, JSON, individual/all clipboard copy with post-completion confirmation, manual clipboard fallback dialog, `.md`/`.json` download, and route/credential/secret redaction.
- Clear-all confirmation and selective clear dialog with single-step undo restoration and `DELETE /api/snapshot` bridge synchronization.
- Global Eye / Eye Off outline visibility toggle and per-annotation visibility controls with `showAll()` undoable recovery, export preservation while hidden, and automatic geometry restoration when shown.
- Event-driven animation pause/resume controller supporting whole-page and selected-element scopes, optional playing video pausing, Annotect UI exclusion, prior playback preservation, and teardown restoration without per-frame document scans.
- Browser-managed animation pause and resume.
- Local HTTP bridge for snapshots and opt-in console error and failed Fetch diagnostics, with separated origin-bound browser sessions, non-browser read-only `readToken` access, concurrent write ordering, and full annotation lifecycle snapshot synchronization.
- Bridge regression tests for authentication, read-only local reader access, origin handling, session isolation, concurrent write sequencing, request validation, and retention limits.

### Changed

- Consolidated the live demo into the marketing site and moved browser regression tests to the web workspace.

- Made Compact the default Markdown feedback export and added an independent Detailed mode with filtered CSS, quoted previews, and optional adapter-reported component source locations.
- Renamed the workspace package scope to `@annotect` and updated package imports and workspace commands.

- Annotect product documentation now has a single canonical feature guide; the bridge CLI accepts validated `--port` / `ANNOTECT_PORT`, treats blank origin configuration as the safe defaults, and reports occupied ports clearly.
- Refined inspection outlines with dashed edges, distinct hover and annotation states, a graphite tooltip, and lime-numbered markers.
- Updated the annotation editor with a selector card, compact hierarchy controls, a feedback character count, segmented priorities, and Motion transitions.
- Simplified Annotect Settings with flat rows and expandable advanced controls, toolbar position, and settings backup. Removed the inline shortcut reference and duplicate Copy JSON action. Theme is under Appearance and feedback export is under Integrations.
- Restyled the floating toolbar as a graphite or porcelain pill with a drag handle, lime Inspect styling, and a labeled Copy action with an annotation count.
- Simplified the collapsed launcher to a single circular button and added a spring transition into the expanded toolbar.
- Inspect can target elements inside open shadow roots, traverse the page with the arrow keys, and open the annotation editor with Enter.
- The solid-theme toolbar can be repositioned by dragging or using the keyboard, remembers its position, shows the annotation count, and offers a separate Inspect toggle.
- The inspector falls back when optional browser APIs are unavailable, contains fatal overlay errors, and keeps local feedback available during bridge outages. Opt-in diagnostic capture bounds pending deliveries and preserves host replacements during teardown.
- Drag selection captures the pointer, deduplicates nested elements, limits each group to 50 members, and records member geometry relative to the selection rectangle. Groups can have an optional name.
- Split the workspace into browser core, React adapter, CLI, and protocol packages. The bridge workspace is `@annotect/cli`.
- Isolated the floating toolbar, hover/annotation overlays, dialogs, and popovers inside open Shadow DOM hosts (`all: initial` boundary plus explicit typography resets) and gated `<AnnotectInspector enabled />` mounting until client mount so SSR emits zero inspector markup without hydration mismatches; documented browser top-layer limitations (`<dialog>.showModal()`, `[popover]`, fullscreen).
- Refined inspection outlines and compacted the hover label dimensions.
- Refined the floating toolbar and button tooltips.

- Unified the toolbar, settings, annotations, inspector overlays, and demo styles around the shared design tokens.
- Refined the annotation popover with collapsible element details, highlighted CSS, and an auto-growing comment field.
- Refined annotation markers and comment editors with clearer selection, element context, and spacing for nearby markers.
- The toolbar launcher transitions to a close icon when expanded.
- Refined the toolbar with light and dark glass surfaces, clearer icon states, and reduced-motion support.
- `<AnnotectInspector />` requires explicit enablement. Diagnostics have separate opt-in controls.
- Snapshot and diagnostics routes require a paired session credential. The bridge binds to loopback, validates browser origins, and expires credentials and retained data.
- Snapshots redact sensitive element content. Diagnostic request URLs omit credentials, query strings, and fragments.
