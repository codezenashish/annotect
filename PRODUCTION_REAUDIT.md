# Production Re-audit (30 November 2026)

## Verdict

**Release blocked. Do not publish.** Workspace installation, builds, types, lint, unit suites, package manifest/pack-list checks, and most Chromium regressions pass. The full Chromium suite is **19/21**: the left-corner toolbar still jumps about 500 px (BUG-03), and the keyboard regression does not reach the Space assertion because Inspect remains off (BUG-06). Phase 10's required runtime profiling and matched enabled-consumer bundle comparison also remain incomplete. The repository is private and no package was published.

This report describes the working tree based on revision `f90679f`, with local modifications present. It is not a clean release candidate or a claim of production readiness.

## Environment and checks

- Node `v26.13.1`; pnpm `9.12.3`; Google Chrome `158.0.8127.88`; Playwright `1.65.1`.
- `CI=true pnpm install --frozen-lockfile` — passed; lockfile was current.
- `pnpm clean` — passed, 5/5 workspace clean tasks.
- `pnpm exec turbo build typecheck lint test --force` — passed, 18/18 tasks, no lint errors. React lint reports five hook warnings.
- `pnpm test:e2e` — **19 passed, 2 failed** in Chromium. Failures: BUG-03 at `e2e/baseline.spec.ts:131` (500.234 px drift) and BUG-06 at `e2e/baseline.spec.ts:152` (Inspect remains `aria-pressed=false` before Space is sent).
- `pnpm --filter @pageprobe/cli build`, `test`, and `typecheck` — passed; 12/12 CLI tests.
- Occupied-port CLI subprocess smoke — exit code 1 with a concise `EADDRINUSE` message and `--port` / `PAGEPROBE_PORT` guidance.
- Frozen install and clean builds did not publish packages. The CLI packaging suite verifies package manifest, executable bin, dist artifacts, and `npm pack --dry-run` file list. Earlier Phase 03 progress records a clean consumer install; it was not repeated in this release-gate run.
- E2E verifies React 19 SSR/hydration and disabled Vite production exclusion. React 18, actual Next.js, Firefox, and WebKit were unavailable/not configured for this run. Mobile browser coverage is Chromium emulation only (375 px targeted); real touch hardware and Safari were not tested.

## Bundle and runtime evidence

The checked-in Vite demo's disabled production build is `223.55 kB` JS / `69.68 kB` gzip and its CSS is `6.71 kB` / `2.00 kB` gzip. This confirms the guarded demo path remains small, but it is not an enabled-consumer measurement.

A local esbuild `0.28.2` minified ESM/browser `es2022` comparison measured the bare `react-dom/client` `createRoot` entry at `222,713 B` / `69,016 B` gzip and `@pageprobe/react` dist entry at `424,811 B` / `125,478 B` gzip. Those entry points are not an equivalent consumer fixture, so no Visor net-cost claim is derived from them. The audit's prior enabled-consumer estimate (`+393.37 KiB` / `+115.54 KiB`; Motion `136,711 B`) used a different fixture and remains the best recorded estimate, not independently reproduced here.

Phase 10 also requires measured mount/unmount cycles, long sessions, 2,500+ nodes, rapid hover/scroll, many annotations, drag frame/layout cost, heap trend, and listener cleanup. These were not measured in this run. Motion and Tailwind dependencies remain; no unsupported savings or behavior-preserving replacement is claimed. The existing diagnostics resilience suite covers Fetch failure delivery and safe teardown when the host replaces `window.fetch`, but no broader third-party wrapper ordering benchmark was run.

## Audit findings

| Issue | Status | Evidence / remaining work |
| --- | --- | --- |
| BUG-01 StrictMode animation controller | **Resolved** | StrictMode browser tests pass repeated pause/resume and unmount/remount behavior; core animation tests pass. |
| BUG-02 package tarball leakage | **Resolved with release caveat** | Packaging test checks manifest, executable, clean dist and pack list; Phase 03 records clean consumer install. Packages remain private and no publish was attempted. |
| BUG-03 corner-position jump | **Open — release blocker** | Full E2E still measures about 500 px horizontal drift on collapse. Phase 07 changes did not resolve it. |
| BUG-04 host CSS leakage | **Resolved** | Chromium hostile host CSS / Shadow DOM isolation test passes. |
| BUG-05 restored refKey collision | **Resolved** | Reload/replaced-node and session lifecycle browser tests pass. |
| BUG-06 Space / undo keyboard behavior | **Unverified — release blocker** | Regression test fails before Space: clicking Inspect leaves `aria-pressed=false`. The implementation and undo scope need reliable browser verification. |
| BUG-07 bridge synchronization | **Resolved** | Bridge synchronization E2E passes create/group/edit/delete/undo/redo/reconnect/clear and local reader authentication cases. |
| BUG-08 closed Settings visibility | **Resolved** | Added browser regression confirms closed wrapper is hidden and inert. |
| BUG-09 integration helper clipping | **Resolved** | Added browser regression confirms helper text wraps without horizontal overflow. |
| BUG-10 CLI config and port errors | **Resolved** | CLI unit tests cover blank/default origins, invalid origins, port validation and precedence; occupied-port smoke exits cleanly. |
| BUG-11 partial text overlap | **Resolved** | Core selection unit suite covers 75% heading overlap and nested parent deduplication; member cap remains bounded. |

## Compatibility and limits

The package declares React `>=18`, while the current demo and browser suite run React 19 only. React 18 compatibility is unverified. The project has no installed/configured Firefox or WebKit Playwright projects, and no actual Next.js fixture; SSR behavior is tested through `renderToString` and React 19 `hydrateRoot` in Chromium. Top-layer browser UI remains above Visor overlays by design. Real Safari, mobile touch devices, and operating-system coverage are unverified.

## Release decision

Do not publish until BUG-03 and BUG-06 pass stable browser regressions, Phase 10 runtime profiling and a matched enabled-consumer bundle comparison are documented, and required React/browser compatibility is either verified or explicitly excluded from the supported release matrix. Phase 12 is therefore **FAIL / release blocked**, not PASS.
