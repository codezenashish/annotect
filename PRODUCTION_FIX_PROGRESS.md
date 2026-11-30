# Visor — Production Fix Progress Report

**Source Plan:** Historical production fix plan, superseded by this progress report and the re-audit.\
**Audit Baseline:** `PRODUCTION_AUDIT.md` (30 November 2026)\
**Policy:** Ek phase ek baar mein execute hoga. Har phase ke baad regression checks chalenge, yeh report Hinglish mein update hogi, aur user ke approval ke baad hi agla phase start hoga.

---

## Overall Phase Progress

| Phase | Status | Tests / Evidence | Remaining Blockers |
|---|---|---|---|
| **01 — Baseline and regression infrastructure (P0)** | **PASS** | `pnpm build` (`5/5` tasks, exit `0`), `pnpm typecheck` (`5/5` tasks, exit `0`), `pnpm lint` (`5/5` real ESLint tasks, exit `0`, `0` errors / `5` baseline warnings), `pnpm test` (`98/98` pass, exit `0`), `pnpm test:e2e` Chromium (`2` passed, `5` known audit failures reproduced cleanly, exit `1`) | Known audit bugs intentionally failing in E2E until Phases 02/06/07/09; `Firefox` & `WebKit` browsers locally unavailable |
| **02 — StrictMode lifecycle (P0, BUG-01)** | **PASS** | `pnpm exec turbo build typecheck lint test --force` (`18/18` tasks, exit `0`, `101/101` unit pass), StrictMode E2E (`3/3` pass: `BUG-01` + repeated CSS/WAAPI/video/listener + unmount/remount); full `pnpm test:e2e` (`5/9` pass, `4` remaining non-Phase-02 baseline bugs) | `BUG-01` resolved; remaining `4` E2E failures belong to Phases 06/07/09; `Firefox` & `WebKit` unavailable locally |
| **03 — Packaging and build hygiene (P0, BUG-02)** | **PASS** | `pnpm clean && pnpm exec turbo build typecheck lint test --force` (`18/18` tasks, exit `0`, **`104/104` unit pass** incl. `+3` packaging suites, `0` lint errors); clean tarball consumer install (`pnpm` overrides) + `tsc --strict --skipLibCheck:false` + runtime ESM imports + `pageprobe` CLI bin smoke PASS; reproducible clean rebuilds (`203` dist files identical) | `"private": true` intentionally retained until Phase 12 release gate; local tarballs use temporary `pnpm-workspace.yaml` `overrides` for non-published workspace packages; `pnpm test:e2e` (`5/9` pass, same `4` remaining non-Phase-03 failures) |
| **04 — Annotation state and persistence (P1, BUG-05)** | **PASS** | `pnpm exec turbo build typecheck lint test --force` (`18/18` tasks, exit `0`, **`108/108` unit pass** incl. `+4` Phase 04 tests, `0` lint errors); Phase 04 Chromium E2E (`4/4` pass: `BUG-05` replaced DOM/edit/delete/undo/redo + marquee group reload + corrupt/TTL/quota + dynamic `projectKey`/`persistence` StrictMode switch); full `pnpm test:e2e` (**`9/13` pass**, same `4` remaining non-Phase-04 baseline bugs) | `BUG-05` aur `projectKey`/persistence semantics resolved; remaining `4` E2E failures belong to Phases 06/07/09; `Firefox` & `WebKit` unavailable locally |
| **05 — Bridge synchronization and local reader authentication (P1, BUG-07 & security)** | **PASS** | `pnpm exec turbo build typecheck lint test --force` (`18/18` tasks, exit `0`, **`113/113` unit pass** incl. `+5` Phase 05 tests, `0` lint errors); `e2e/bridge-sync.spec.ts` (`2/2` pass) + `e2e/baseline.spec.ts -g "Bridge"` (`1/1` pass); full `pnpm test:e2e` (**`11/15` pass**, same `4` remaining non-Phase-05 failures) | `BUG-07` aur local `readToken` security separation resolved; remaining `4` E2E failures belong to Phases 06/07/09; `Firefox` & `WebKit` unavailable locally |
| **06 — UI isolation and SSR (P1, BUG-04 & SSR)** | **PASS** | `pnpm exec turbo build typecheck lint test --force` (`18/18` tasks, exit `0`, `113/113` unit pass, `0` lint errors); `e2e/ui-isolation-ssr.spec.ts` (`4/4` pass) + `e2e/baseline.spec.ts -g "BUG-04\|SSR"` (`2/2` pass); full `pnpm test:e2e` (**`17/19` pass**, sirf `BUG-03` Phase 07 aur `Mobile 375px` Phase 09 remaining) | `BUG-04` aur SSR/hydration gap resolved; `apps/web` mein Next.js installed nahi hai (placeholder only), isliye SSR/hydration ko real Node `renderToString` + React 19 Chromium `hydrateRoot` se verify kiya gaya; `Firefox` & `WebKit` locally unavailable |
| 07 — Toolbar position and shortcuts (P1, BUG-03/06) | FAIL | Full Chromium suite: BUG-03 drift `500.234px`; BUG-06 test fails before Space assertion (`Inspect` remains off). | Fix corner anchoring and repair/verify keyboard activation and shortcut scope. |
| 08 — State and component architecture (P1) | PASS | `pnpm exec turbo build typecheck lint test --force` (`18/18` tasks successful; package unit suites pass; `0` lint errors, `5` existing React hook warnings) | `ActivePageProbe` orchestration remains large; broader component/context extraction deferred because the listener lifecycle fix was localized and no measured need justified broader coupling changes |
| 09 — Settings, mobile and selection UX (P2/P3, BUG-08/09/11) | PASS | `pnpm exec turbo build typecheck lint test --force` (`18/18` successful; added heading-overlap/dedup unit case); Chromium `e2e/baseline.spec.ts -g "Mobile viewport|Settings close hides"` (`2/2` pass at 375px; verified scroll-to-Copy Prompt, hidden closed panel, inert state, and wrapping integration hints) | 414px and 601px boundary widths, dark/light and reduced-motion browser checks were not run; existing 5 React hook lint warnings remain |
| 10 — Performance and dependencies (P2) | PENDING | Measured with esbuild `0.28.2`, minified ESM/browser target `es2022`: bare ReactDOM `createRoot` baseline `222,713 B` JS / `69,016 B` gzip; bundled `@pageprobe/react` dist entry `424,811 B` / `125,478 B` gzip. Existing Vite React demo production bundle after Phase 09: `223.55 kB` JS / `69.68 kB` gzip (disabled production path). `packages/react/dist/annotation.css` is `4,389 B`; Tailwind dependencies retained pending output-equivalence validation. | Audit's enabled-consumer baseline (`+393.37 KiB` / `+115.54 KiB`) uses a different build fixture and is not directly comparable to this measurement. Current matched consumer build, dependency-level metafile, before/after optimization, repeated mount/long-session/2,500-node/rapid-hover-scroll/large-annotation/drag frame and heap measurements, and listener cleanup profiling remain unverified. Motion remains a candidate; no replacement claimed. |
| 11 — CLI, documentation and branding (P2/P3, BUG-10) | PASS | `pnpm exec turbo build typecheck lint test --force` (`18/18` tasks successful, `0` lint errors); CLI unit tests cover blank/default and malformed origins, `--port` / environment precedence and port range; subprocess smoke test for occupied port exits `1` with concise `EADDRINUSE` guidance. Canonical feature guide is `docs/FEATURES.md`; API/README document React peer range, SSR/development entry, disabled production behavior, top-layer limits, CLI config and Visor product naming. | Private workspace packages remain unpublished as documented. Package names `@pageprobe/*`, CLI `pageprobe`, and API component `PageProbe` remain technical identifiers; phase 10 performance profiling remains pending. |
| 09 — Settings, mobile and selection UX (P2/P3, BUG-08/09/11) | PASS | See detailed phase row above; focused Chromium 2/2. | 414px/601px and dark/light/reduced-motion browser checks remain unverified. |
| 10 — Performance and dependencies (P2) | PENDING | See detailed phase row above. | Runtime profiling and matched enabled-consumer comparison remain unverified. |
| 11 — CLI, documentation and branding (P2/P3, BUG-10) | PASS | See detailed phase row above; workspace checks 18/18 and CLI suite 12/12. | React 18/actual Next.js not verified; packages remain private. |
| 12 — Release verification (P0 release gate) | FAIL | `CI=true pnpm install --frozen-lockfile`; `pnpm clean`; forced workspace build/typecheck/lint/test `18/18`; `pnpm test:e2e` **19/21**, two Phase 07 failures. Required re-audit written to [PRODUCTION_REAUDIT.md](PRODUCTION_REAUDIT.md). | Release blocked by BUG-03/06 browser failures, Phase 10 profiling, and unverified React 18/Next.js/Firefox/WebKit coverage. |

---

## Phase 01 — Baseline and regression infrastructure (P0)

**Status:** **PASS**

### 1. Environment & Baseline Snapshot
- **Node.js:** `v26.13.1`
- **pnpm:** `9.12.3` (Workspace store directory: `/tmp/.pnpm-store`)
- **Available Browser:** `/usr/bin/google-chrome-stable` (`Google Chrome 158.0.8127.88`)
- **Unavailable Browsers (tracked separately):** `firefox`, `webkit`, aur Playwright pre-downloaded browser binaries (`/home/ashish/.cache/ms-playwright` absent hai) local container mein available nahi hain.
- **Built `dist/` Disk Footprints (`du -sb`):**
  - `packages/protocol/dist`: `3,580 B`
  - `packages/core/dist`: `318,349 B`
  - `packages/cli/dist`: `35,465 B`
  - `packages/react/dist`: `625,853 B`
  - `examples/react-vite/dist`: `230,659 B` (`index.html` `0.40 kB`, CSS `6.71 kB` / `2.00 kB` gzip, JS `223.55 kB` / `69.68 kB` gzip)
- **Git Status before Phase 01 edits:** `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json` modified the; koi existing Visor source file modified nahi kiya gaya.

### 2. Implementation Summary (Phase 01 Only)
1. **Pinned DevDependencies (`devDependencies` root mein install hui):**
   - `eslint@10.16.0`
   - `@eslint/js@10.0.1`
   - `typescript-eslint@8.74.0`
   - `eslint-plugin-react-hooks@7.1.1`
   - `globals@17.14.0`
   - `@playwright/test@1.65.1`
2. **Real ESLint Configuration & Turbo Wiring:**
   - Root par [eslint.config.mjs](./eslint.config.mjs) add kiya (`@eslint/js` recommended + `typescript-eslint` recommended + `eslint-plugin-react-hooks` `rules-of-hooks: error`, `exhaustive-deps: warn`).
   - Intentional control-char sanitization regexes (`no-control-regex: off`), test mock `this`-alias (`**/test/**`), aur `no-useless-assignment: warn` configure kiya gaya taki sabhi 5 package tasks execute ho sakein aur existing findings cleanly report hon.
   - Sabhi 5 workspace packages (`packages/protocol`, `packages/core`, `packages/cli`, `packages/react`, `examples/react-vite`) mein `"lint": "eslint -c ../../eslint.config.mjs ."` script add ki gayi.
   - [turbo.json](./turbo.json) mein `lint` task ko `inputs: ["$TURBO_DEFAULT$", "../../eslint.config.mjs"]` ke sath wire kiya gaya.
3. **Playwright Browser Regression Harness (`e2e`):**
   - Root par [playwright.config.ts](./playwright.config.ts) aur root `package.json` mein `"test:e2e": "playwright test"` script add ki.
   - [e2e/baseline.spec.ts](./e2e/baseline.spec.ts) mein 7 real regression tests likhe gaye (StrictMode animation pause, Host `!important` CSS isolation, Top-Left corner collapse drift, Annotation lifecycle + session persistence + Delete session, Bridge pairing + diagnostics + unauth GET check, SSR `renderToString`, aur Mobile `375x667` toolbar fit).
   - [.gitignore](./.gitignore) mein `playwright-report/` aur `test-results/` ignore add kiya gaya.
   - [docs/TESTING.md](./docs/TESTING.md) mein `pnpm lint`, `pnpm test:e2e`, Chromium resolution, aur unavailable browsers update kiye gaye.

### 3. Changed Files
- [eslint.config.mjs](./eslint.config.mjs) *(new)*
- [playwright.config.ts](./playwright.config.ts) *(new)*
- [e2e/baseline.spec.ts](./e2e/baseline.spec.ts) *(new)*
- [package.json](./package.json) *(updated devDependencies + `test:e2e`)*
- [pnpm-lock.yaml](./pnpm-lock.yaml) *(updated)*
- [turbo.json](./turbo.json) *(updated `lint` inputs)*
- [.gitignore](./.gitignore) *(updated Playwright artifacts)*
- [docs/TESTING.md](./docs/TESTING.md) *(updated tooling & browser docs)*
- [packages/protocol/package.json](./packages/protocol/package.json) *(added `lint` script)*
- [packages/core/package.json](./packages/core/package.json) *(added `lint` script)*
- [packages/cli/package.json](./packages/cli/package.json) *(added `lint` script)*
- [packages/react/package.json](./packages/react/package.json) *(added `lint` script)*
- [examples/react-vite/package.json](./examples/react-vite/package.json) *(added `lint` script)*

### 4. Commands Run & Verification Results

| Command | Exit Code | Output / Counts | Notes |
|---|---|---|---|
| `pnpm build` | `0` | `5 successful, 5 total` (`protocol`, `core`, `cli`, `react`, `example-react-vite`) | Clean TypeScript + CSS + Vite demo production build |
| `pnpm typecheck` | `0` | `5 successful, 5 total` (`protocol`, `core`, `cli`, `react`, `example-react-vite`) | Strict TS typecheck pass |
| `pnpm lint` | `0` | `5 successful, 5 total` real ESLint tasks; `0` errors, `5` warnings | Warnings surfaced: `packages/core/src/sessionPersistence.ts:732` (`no-useless-assignment`), `packages/react/src/AnnotationLayer.tsx:331,358` (3x `exhaustive-deps`), `packages/react/src/PageProbe.tsx:545` (1x `exhaustive-deps`) |
| `pnpm exec eslint playwright.config.ts e2e/` | `0` | `0` errors, `0` warnings | Playwright config aur spec cleanly linted |
| `pnpm test` | `0` | **`98 / 98` PASS** (`@pageprobe/core`: `42/42`, `@pageprobe/cli`: `7/7`, `@pageprobe/react`: `49/49`) | Existing baseline test suite intact |
| `pnpm test:e2e` | `1` | **`2 passed`, `5 failed` (`7` total Chromium specs)** | Neeche breakdown dekhein — 5 failures actual known audit bugs ko reproduce karti hain |

#### Playwright Chromium Baseline Breakdown (`e2e/baseline.spec.ts`)
- **PASSED (`2`):**
  1. `Annotation lifecycle, session persistence across reload, and Delete session` — Annotation create, count badge (`1`), reload recovery, aur Settings -> Integrations `Delete session` pass.
  2. `Bridge pairing, diagnostics capture, and unauthenticated read rejection` — CLI bridge pair (`Bridge paired for this tab.`), diagnostics opt-in, snapshot push, aur unauthenticated `GET /api/snapshot` -> `401` pass.
- **KNOWN AUDIT FAILURES REPRODUCED HONESTLY (`5`):**
  1. `StrictMode animation pause & resume (BUG-01 [P0])` — Click ke baad `Resume website animations` button nahi milta (`AnimationPauseController` effect cleanup mein permanently dispose ho jata hai).
  2. `Host CSS overrides with !important (BUG-04 [P1])` — Toolbar `Inspect` button par host `font-size: 28px !important` leak hota hai kyunki `InspectToolbar` Shadow DOM ke bahar hai.
  3. `Top-left corner preset collapse drift (BUG-03 [P1])` — `Top left` par collapse karne se `left` coordinate `500.25px` jump karta hai (`<= 2px` expected).
  4. `SSR renderToString (<PageProbe enabled />)` — `enabled={false}` emits `0` bytes, lekin `enabled={true}` **`29,259` bytes** markup/styles SSR HTML mein emit karta hai.
  5. `Mobile viewport (375x667) expanded toolbar` — `Settings` (`right: 388`) aur `Copy Prompt` (`right: 511.6875`) viewport `375px` ke bahar clip ho rahe hain.

### 5. Phase 01 Acceptance Checklist
- [x] Git status, runtime/package manager versions, existing build/test counts aur package sizes capture ho gaye.
- [x] Root ESLint config (`@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals`), sabhi 5 package `lint` scripts, aur Turbo `lint` wiring add aur execute hui (zero-task lint nahi hai).
- [x] `node:test` retained aur sabhi `98/98` tests PASS.
- [x] Playwright Chromium regression harness + fixtures (`playwright.config.ts`, `e2e/baseline.spec.ts`) add aur run kiye gaye; StrictMode, host CSS, toolbar corners, persistence, bridge, SSR, aur mobile baseline recorded.
- [x] Unavailable browsers (`Firefox`, `WebKit`) aur 5 known audit failures bina hide kiye accurately track kiye gaye.

### 6. Next Phase
- **Phase 02 — StrictMode lifecycle (P0, BUG-01)** *(Completed below)*.

---

## Phase 02 — StrictMode lifecycle (P0, BUG-01)

**Status:** **PASS**

### 1. Root Cause
- [PageProbe.tsx](./packages/react/src/PageProbe.tsx#L148-L163) mein `liveElementsRef` aur `animationControllerRef` ko render ke dauran `useRef` par initialize karke `useEffect(() => () => animationController.dispose(), ...)` se dispose kiya ja raha tha.
- React `<StrictMode>` mein effect `setup -> cleanup -> setup` cycle ke dauran `animationController.dispose()` run hota hai, jisse `disposed = true` set ho jata hai aur `listeners` clear ho jaate hain. Re-setup par `animationControllerRef.current` usi permanently disposed controller ko point karta rehta tha — isliye button click par `setPaused(true)` no-op ho jata tha (`aria-pressed` aur animations toggle nahi hote the).
- Saath hi [annotations.ts](./packages/core/src/annotations.ts#L341-L446) mein `LiveElementRegistry.dispose()` `elementToKey` WeakMap reset nahi karta tha aur disposed registry ke baad `resolve()` / `register()` ko explicitly guard nahi karta tha, aur [animationControl.ts](./packages/core/src/animationControl.ts#L454-L460) mein `subscribe()` post-dispose guard missing tha aur `collectShadowRootsFromTargets` selected elements ke parent `ShadowRoot` ko cover nahi karta tha.

### 2. Implementation Summary (Phase 02 Only)
1. **Controller Lifecycle & Shadow Scope (`packages/core/src/animationControl.ts`):**
   - `AnimationPauseController` par `isDisposed(): boolean` add kiya taki React ya koi consumer permanently disposed instance detect kar sake without reusing it.
   - `subscribe(listener)` ko `if (disposed) return () => {};` se guard kiya taki disposed controller par kabhi listener attach na ho.
   - `collectShadowRootsFromTargets` mein `target.shadowRoot` ke saath `target.getRootNode()` (jab `ShadowRoot` ho) bhi include kiya.
   - Pre-existing paused animations/videos (`playState === "paused"`, `video.paused === true`, `video.ended === true`) ko `ownedAnimations`/`ownedVideos` se bahar rakhne aur `detachObservers()`/`dispose()` par sabhi listeners/observers cleanup verify kiya.
2. **LiveElementRegistry Lifecycle (`packages/core/src/annotations.ts`):**
   - `LiveElementRegistry` par `isDisposed(): boolean` add kiya.
   - `dispose()` par `disposed = true`, `elementToKey = supportsWeakMap ? new WeakMap() : null`, `keyToElement.clear()`, aur `detachedKeys.clear()` ensure kiya; post-dispose `resolve`, `resolveAll`, `pruneDisconnected`, aur `register` koi stale target retain ya resolve nahi karte.
3. **React StrictMode Safe State Lifecycle (`packages/react/src/PageProbe.tsx`):**
   - Render-time ref mutation hata kar `useState` initializers aur StrictMode-safe `useEffect` guards add kiye (`liveElements.isDisposed()` / `animationController.isDisposed()` true milne par fresh controller/registry instantiate hoti hai, aur permanently disposed instances kabhi reuse nahi hote).
   - `latestPreferences` ref track karke re-created controller ko current `animationScope` & `pauseVideos` defaults milte hain, aur `[animationController, ...]` sync effects turant target/settings sync karte hain.
4. **Regression Tests Added:**
   - [animationControl.test.mjs](./packages/core/test/animationControl.test.mjs): 3 repeated `pause()/resume()` cycles (zero duplicate document listeners/observers, pre-paused CSS/WAAPI/video untouched), post-`dispose()` inertia, aur open `ShadowRoot` selection scope tests (`+2` tests).
   - [annotations.test.mjs](./packages/core/test/annotations.test.mjs): `LiveElementRegistry.isDisposed()` aur post-dispose non-retention test (`+1` test).
   - [strictmode-animations.spec.ts](./e2e/strictmode-animations.spec.ts): Real Chromium `<StrictMode>` mein CSS `@keyframes` + WAAPI + `<video>` + pre-paused preservation + 3 repeated toggles + `Document.prototype.addEventListener/removeEventListener` balance (`active === 1` paused, `0` resumed) + dynamic unmount/remount host restoration test (`+2` Playwright E2E specs).
   - [baseline.spec.ts](./e2e/baseline.spec.ts): `BUG-01` assertion ko `el.getAnimations()[0]?.playState` + rendered `transform` freeze check par update kiya (kyunki WAAPI `animation.pause()` playback aur visual transform pause karta hai, computed CSS property string `animationPlayState` override nahi karta).

### 3. Changed Files
- [packages/core/src/animationControl.ts](./packages/core/src/animationControl.ts)
- [packages/core/src/annotations.ts](./packages/core/src/annotations.ts)
- [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx)
- [packages/core/test/animationControl.test.mjs](./packages/core/test/animationControl.test.mjs)
- [packages/core/test/annotations.test.mjs](./packages/core/test/annotations.test.mjs)
- [e2e/baseline.spec.ts](./e2e/baseline.spec.ts)
- [e2e/strictmode-animations.spec.ts](./e2e/strictmode-animations.spec.ts) *(new)*

### 4. Before / After Evidence & Commands Run

| Command | Exit Code | Result / Before -> After |
|---|---|---|
| `pnpm exec playwright test e2e/strictmode-animations.spec.ts e2e/baseline.spec.ts -g "StrictMode"` | `0` | **Before:** `BUG-01` failed (`Resume website animations` button not found). **After:** **`3/3` PASS** (`BUG-01` + repeated CSS/WAAPI/video/listener balance + unmount/remount restoration). |
| `pnpm exec turbo build typecheck lint test --force` | `0` | **`18/18` tasks PASS** (0 cached): build (`5/5`), typecheck (`5/5`), lint (`5/5`, `0` errors / `5` pre-existing warnings), node tests (**`101/101` PASS** — `core`: `45/45`, `cli`: `7/7`, `react`: `49/49`). |
| `pnpm exec eslint playwright.config.ts e2e/` | `0` | `0` errors, `0` warnings. |
| `pnpm test:e2e` (Full Chromium suite) | `1` | **Before:** `2/7` passed (`5` failed). **After:** **`5/9` passed**, **`4` failed** (`BUG-04` Phase 06, `BUG-03` Phase 07, `SSR` Phase 06, `Mobile 375px` Phase 09 — all expected non-Phase-02 baseline failures). |

### 5. Phase 02 Acceptance Checklist
- [x] `PageProbe.tsx` aur `animationControl.ts` mein StrictMode `setup -> cleanup -> setup` controller lifecycle safe hai; permanently disposed controller/registry reuse nahi hota.
- [x] `LiveElementRegistry` lifecycle, listeners, observers aur media state teardown par cleanly restore hote hain.
- [x] Pre-existing paused CSS animations, WAAPI, aur `<video>` untouched rehte hain; sirf Visor-paused animations resume hote hain.
- [x] Real browser button `aria-pressed` toggle, CSS/WAAPI/video pause & resume, repeated toggles, unmount/remount restoration, aur zero duplicate listeners verified.

### 6. Next Phase
- **Phase 03 — Packaging and build hygiene (P0, BUG-02)** *(Completed below)*.

---

## Phase 03 — Packaging and build hygiene (P0, BUG-02)

**Status:** **PASS**

### 1. Root Cause
- Charon packages (`@pageprobe/protocol`, `@pageprobe/core`, `@pageprobe/cli`, `@pageprobe/react`) mein `"files"` whitelist missing tha, isliye `npm pack` / `pnpm pack` mein `.turbo/*.log`, `src/`, `test/`, `scripts/`, aur `tsconfig.json` bundle ho jaate the.
- Package `"build"` scripts purana `dist/` clean nahi karti thin, jiske kaaran `@pageprobe/react/dist` mein purani orphan files (`bridge.*`, `client.*`, `diagnostics.*`, `inspectionGeometry.*` — total `16` stale files) zinda thin.
- [packages/react/src/settingsStyles.ts](./packages/react/src/settingsStyles.ts), [annotationStyles.ts](./packages/react/src/annotationStyles.ts), [inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts), [preferencesPanelStyles.ts](./packages/react/src/preferencesPanelStyles.ts), [outlineStyles.ts](./packages/react/src/outlineStyles.ts), aur [hoverInspectorStyles.ts](./packages/react/src/hoverInspectorStyles.ts) par explicit `: string` annotation nahi tha, jisse TypeScript `.d.ts` files mein `~67 KB` CSS string literals emit karta tha.
- [embed-tokens.mjs](./packages/react/scripts/embed-tokens.mjs) `dist/designTokens.js` toh generate karta tha, lekin `dist/designTokens.d.ts` nahi likhta tha.
- Source maps (`*.js.map` / `*.d.ts.map`) across all 4 packages check kiye gaye: `sourcesContent` kisi bhi `.map` file mein present nahi hai (`0` occurrences; sirf relative `../src/*.ts` paths + mappings).

### 2. Implementation Summary (Phase 03 Only)
1. **Explicit `: string` Types on Style Exports & `designTokens.d.ts` Generation:**
   - Sabhi 8 CSS string constants across 6 `*Styles.ts` modules par `: string` type annotation add kiya gaya.
   - [embed-tokens.mjs](./packages/react/scripts/embed-tokens.mjs) ab `dist/designTokens.js` ke saath `dist/designTokens.d.ts` bhi emit karta hai (`export const designTokens: string; export const pageProbeVersion: string;`).
2. **Manifests, Licenses, `"files"` Whitelist & Cross-Platform `clean` Before Build:**
   - Charon packages ke `package.json` ([protocol](./packages/protocol/package.json), [core](./packages/core/package.json), [cli](./packages/cli/package.json), [react](./packages/react/package.json)) mein `"license": "MIT"`, `"files": ["dist", "LICENSE"]`, `sideEffects` metadata (`false` for `protocol`/`core`; `["./dist/annotation.css", "*.css"]` for `react`), cross-platform Node `"clean"` (`fs.rmSync('dist', { recursive: true, force: true })`), aur build se pehle automatic `dist` cleanup add kiya gaya.
   - `@pageprobe/cli` build ke baad `fs.chmodSync('dist/index.js', 0o755)` add kiya gaya taki packed CLI bin (`pageprobe`) executable mode ke saath ship ho.
   - Sabhi packages par `"private": true` release gate tak intact rakha gaya hai; root MIT `LICENSE` charon packages mein copy kiya gaya (`packages/*/LICENSE`).
   - [examples/react-vite/package.json](./examples/react-vite/package.json) mein bhi cross-platform `"clean"` script add ki gayi aur `packages/cli/package.json` `"test"` script ko `node --test test/*.test.mjs` par update kiya gaya.
3. **Packaging & Build Hygiene Regression Tests Added:**
   - [packages/core/test/packaging.test.mjs](./packages/core/test/packaging.test.mjs) (`@pageprobe/protocol` + `@pageprobe/core` manifests, zero orphan `dist/`, zero `sourcesContent`, `npm pack --dry-run --json` audit).
   - [packages/cli/test/packaging.test.mjs](./packages/cli/test/packaging.test.mjs) (`@pageprobe/cli` manifest, `bin.pageprobe`, shebang + `0755` executable check, zero orphan `dist/`, `npm pack --dry-run --json` audit).
   - [packages/react/test/packaging.test.mjs](./packages/react/test/packaging.test.mjs) (`@pageprobe/react` manifest, `./tokens.css` export, `dist/designTokens.d.ts`, `legacyOrphan` absence, `< 250B` `*Styles.d.ts` checks, zero `sourcesContent`, `npm pack --dry-run --json` audit).

### 3. Changed & Added Files
- [packages/react/src/settingsStyles.ts](./packages/react/src/settingsStyles.ts)
- [packages/react/src/annotationStyles.ts](./packages/react/src/annotationStyles.ts)
- [packages/react/src/inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts)
- [packages/react/src/preferencesPanelStyles.ts](./packages/react/src/preferencesPanelStyles.ts)
- [packages/react/src/outlineStyles.ts](./packages/react/src/outlineStyles.ts)
- [packages/react/src/hoverInspectorStyles.ts](./packages/react/src/hoverInspectorStyles.ts)
- [packages/react/scripts/embed-tokens.mjs](./packages/react/scripts/embed-tokens.mjs)
- [packages/protocol/package.json](./packages/protocol/package.json) & [packages/protocol/LICENSE](./packages/protocol/LICENSE) *(new copy)*
- [packages/core/package.json](./packages/core/package.json) & [packages/core/LICENSE](./packages/core/LICENSE) *(new copy)*
- [packages/cli/package.json](./packages/cli/package.json) & [packages/cli/LICENSE](./packages/cli/LICENSE) *(new copy)*
- [packages/react/package.json](./packages/react/package.json) & [packages/react/LICENSE](./packages/react/LICENSE) *(new copy)*
- [examples/react-vite/package.json](./examples/react-vite/package.json)
- [packages/core/test/packaging.test.mjs](./packages/core/test/packaging.test.mjs) *(new)*
- [packages/cli/test/packaging.test.mjs](./packages/cli/test/packaging.test.mjs) *(new)*
- [packages/react/test/packaging.test.mjs](./packages/react/test/packaging.test.mjs) *(new)*

### 4. Before / After Packaging Measurements & Consumer Verification

| Package | Before (`npm pack --dry-run`) | After (`npm pack --dry-run` / `pnpm pack`) | Notes |
|---|---|---|---|
| `@pageprobe/protocol` | `20` files (`1.9 kB` / `5.4 kB`), `.turbo` + `src` + `tsconfig.json` | **`14` files** (`2.3 kB` / `5.3 kB`), sirf `package.json`, `LICENSE`, `dist/*` | `+LICENSE` added, `.turbo`/`src`/`tsconfig.json` removed |
| `@pageprobe/core` | `80` files (`118.7 kB` / `567.9 kB`), `.turbo` + `src` + `test` + `tsconfig.json` | **`54` files** (`64.4 kB` / `321.7 kB`), sirf `package.json`, `LICENSE`, `dist/*` | `-45.7%` tarball size; `"workspace:*"` resolved to `"0.1.0"` via `pnpm pack` |
| `@pageprobe/cli` | `22` files (`16.3 kB` / `62.4 kB`), `.turbo` + `src` + `test` + `tsconfig.json` | **`14` files** (`10.0 kB` / `37.5 kB`), sirf `package.json`, `LICENSE`, `dist/*` | `dist/index.js` executable `-rwxr-xr-x`; `"workspace:*"` resolved to `"0.1.0"` |
| `@pageprobe/react` | `195` files (`203.0 kB` / `1.0 MB`), `.turbo` + `src` + `test` + `scripts` + `16` orphan `dist/*` | **`129` files** (`106.9 kB` / `532.2 kB`), sirf `package.json`, `LICENSE`, `dist/*` | **`-47.3%`** tarball size; `*Styles.d.ts` `~67 KB` -> `667 B`; `packages/react/dist` `625,853 B` -> `529,673 B` |

#### Clean Isolated Consumer Install Verification (Temporary `/tmp/visor-consumer-test`, Cleaned After Check)
- Kyunki packages abhi npm registry par published nahi hain (`"private": true`), `pnpm pack` se `workspace:*` `"0.1.0"` par resolve hone ke baad isolated consumer project mein **temporary `pnpm-workspace.yaml` `overrides`** (`"@pageprobe/protocol"` aur `"@pageprobe/core"` ko local `.tgz` paths par point karke) install test chala:
  - `tsc --noEmit` (`moduleResolution: "NodeNext"`, `strict: true`, `skipLibCheck: false`): **exit `0`** (imports `@pageprobe/protocol`, `@pageprobe/core`, `@pageprobe/cli`, `@pageprobe/react`, `@pageprobe/react/tokens.css`).
  - Node ESM runtime imports check (`BRIDGE_HOST === "127.0.0.1"`, `DEFAULT_SERVER_PORT === 4141`, `createAnnotationStore`, `createPageProbeBridge`, `startServer`, `PageProbe`, `@pageprobe/react/tokens.css` `4,389 B`): **exit `0`**.
  - CLI binary (`node_modules/.bin/pageprobe`) execution: `"PageProbe bridge listening on http://127.0.0.1:4141"` + pairing token printed, graceful `SIGTERM` exit: **exit `0`**.

#### Commands Run at Phase 03 Boundary

| Command | Exit Code | Output / Counts |
|---|---|---|
| `pnpm clean && pnpm exec turbo build typecheck lint test --force` | `0` | **`18/18` tasks PASS**: build (`5/5`), typecheck (`5/5`), lint (`5/5`, `0` errors / `5` pre-existing baseline warnings), unit tests (**`104/104` PASS** — `core`: `46/46`, `cli`: `8/8`, `react`: `50/50`) |
| `pnpm exec eslint playwright.config.ts e2e/` | `0` | `0` errors, `0` warnings |
| Clean rebuild reproducibility check (`pnpm clean && pnpm build` x2) | `0` | Exact identical output across runs (`203` files across `packages/*/dist`; `cli` `35,465 B`, `core` `319,841 B`, `protocol` `3,580 B`, `react` `529,673 B`, `example-react-vite` `230,659 B`) |
| `pnpm test:e2e` (Full Chromium suite) | `1` | **`5/9` PASS**, **`4` failed** (`BUG-04` Phase 06, `BUG-03` Phase 07, `SSR` Phase 06, `Mobile 375px` Phase 09 — unchanged non-Phase-03 baseline failures; `StrictMode BUG-01` `3/3` + persistence + bridge PASS) |

### 5. Phase 03 Acceptance Checklist
- [x] Sabhi 4 manifests review aur `"files": ["dist", "LICENSE"]`, `"license": "MIT"`, `"exports"`, `"bin"`, aur `"private": true` verified.
- [x] Har package build se pehle cross-platform Node `fs.rmSync('dist')` se clean hota hai; purani `16` orphan files removed; clean rebuilds reproducible hain.
- [x] Zero `.turbo/`, `src/`, `test/`, `scripts/`, `tsconfig.json`, ya `sourcesContent` packed tarballs ya sourcemaps mein.
- [x] CSS `*Styles.ts` exports `: string` annotated (`~67 KB` -> `667 B` total `.d.ts`) aur `dist/designTokens.d.ts` emitted.
- [x] Real packed tarballs isolated clean consumer mein `tsc --strict --skipLibCheck:false`, Node ESM runtime imports, `@pageprobe/react/tokens.css`, aur `pageprobe` CLI binary par verified (with temporary `.tgz` overrides documented).

### 6. Next Phase
- **Phase 04 — Annotation state and persistence (P1, BUG-05)** *(Completed below)*.

---

## Phase 04 — Annotation state and persistence (P1, BUG-05)

**Status:** **PASS**

### 1. Root Cause (`BUG-05` & Project/Persistence Semantics)
1. **Restored `refKey` collision (`el-1` hijacking):** [annotations.ts](./packages/core/src/annotations.ts) mein `createLiveElementRegistry()` hamesha bina restored keys ko reserve kiye `el-1` counter se start karta tha aur bina unique instance tag ke keys allocate karta tha. Reload ke baad agar user kisi naye `<button>` par annotation banata tha toh usko bhi `el-1` assign ho jaata tha (aur `detachedKeys.delete("el-1")` run ho jaata tha).
2. **Insufficient locator identity verification in `resolve()`:** `keyToElement` lookup ke dauran `resolve()` sirf `idMatches && tagMatches` (`snapshot.htmlTagName`) check karta tha — `locator.tagName`, `locator.selector` / `shadowPath`, `snapshot.id`, `snapshot.cssClassName`, aur leaf `textContent` verify nahi karta tha, jisse ek colliding/replaced DOM node purani restored annotation ko hijack kar leta tha.
3. **`projectKey` ignoring & cross-project state leakage:** [PageProbe.tsx](./packages/react/src/PageProbe.tsx) mein `persistenceRef`/`storeRef` initial render par lock rehte the, `projectKey` prop `createAnnotationSessionPersistence(...)` mein forward nahi hota tha (sirf `persistence.projectId` padha jata tha), `{ initialAnnotations }` `createLiveElementRegistry` ko pass nahi hota tha, aur runtime par `projectKey` ya `persistence` badalne par purane project ke annotations/UI draft/snapshots leakage ke saath persist rehte the.

### 2. Implementation Summary (Phase 04 Only)
1. **Collision-Safe LiveElementRegistry & Locator Verification ([packages/core/src/annotations.ts](./packages/core/src/annotations.ts), [packages/core/src/index.ts](./packages/core/src/index.ts)):**
   - `LiveElementRegistryOptions` (`initialAnnotations`, `createKey`) aur `seedAnnotations(annotations)` method add kiya gaya (aur `packages/core/src/index.ts` se export hua).
   - `createRegistryInstanceTag()` (`el-<instanceTag>-<n>`) + `reservedKeys` + `boundLocators` add kiye gaye; restored keys (jaise `"el-1"`) seed hokar reserve hoti hain aur numeric suffix counter unse aage badhta hai.
   - `resolve(reference)` ab verify karta hai: (a) connected DOM state, (b) `areLocatorsCompatible(boundLocator, reference.locator)` (`boundLocators.has(refKey)` na hone par `hierarchy.ts` direct `register()` nodes ke liye lazy `createElementLocator(element)` fallback ke saath) — colliding key alag locator hone par unrelated live element ko hijack ya uski `detachedKeys` ko poison kiye bina `resolveElementReference(reference)` par delegate karta hai, (c) `element.localName === reference.locator.tagName`, aur (d) `matchesReferenceFingerprint(element, reference)` (`locator.id`, `snapshot.htmlTagName`, `snapshot.id`, `snapshot.cssClassName`, leaf `textContent`).
   - `validateSerializedElementReference` & `cloneElementReference` mein `snapshot` validation/cloning ko malformed geometry/style objects ke against defensive banaya gaya.
2. **Project/Persistence Scope Lifecycle ([packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx)):**
   - `readPersistenceScopeConfig`, `isSameProjectSessionScope`, `isSamePersistenceConfig`, `createPersistenceForConfig`, `loadErrorStateFromResult`, aur `createSessionRuntimeState` add kiye gaye.
   - `projectKey` ab `createAnnotationSessionPersistence` mein fallback `projectId` ki tarah forward hota hai, aur `sessionStatus.projectId` accuracy fix hui.
   - `liveElements` initial mount aur StrictMode re-creation dono par `{ initialAnnotations: store.getAnnotations() }` se seed hota hai.
   - Dynamic `[persistence, projectKey, sessionState, syncBridgeSnapshot]` effect:
     - Identical config (even inline object literals across renders) par no-op rehta hai.
     - Project/session/storage scope badalne par fresh `persistence` load hota hai, fresh `AnnotationStore` + seeded `LiveElementRegistry` bante hain, `draft`/selection/copy/error UI state reset hoti hai, aur `syncBridgeSnapshot(previous, next)` call hota hai taki cross-project leakage zero rahe.
     - Same-scope `enabled: true -> false` par in-memory annotations preserve rehte hain aur storage detach hoti hai (`storageStatus: "disabled"`).
     - Same-scope `enabled: false -> true` par storage load hokar restored annotations + seeded `liveElements` cleanly adopt hote hain.
     - Sirf limits (`ttlMs`, `maxAnnotations`, `maxBytes`, `maxSessions`) badalne par store discard kiye bina `persistence` recreate hota hai.
3. **Regression Tests Added (Unit + React + Real Chromium E2E):**
   - [packages/core/test/annotations.test.mjs](./packages/core/test/annotations.test.mjs) (`+2` tests): `BUG-05` restored `"el-1"` non-resolution against newly registered unrelated buttons, adversarial `createKey: () => "el-1"` collision + `detachedKeys` non-poisoning, cross-registry uniqueness, aur defensive snapshot schema validation.
   - [packages/core/test/sessionPersistence.test.mjs](./packages/core/test/sessionPersistence.test.mjs) (`+1` test): reload par replaced DOM node unresolved rehna, non-contiguous numbering (`#2`, `#4` -> `#5`), `kind: "area"` + `groupName`, `hidden: true`, `priority`, aur edit/delete/undo/redo + persistence round-trip.
   - [packages/react/test/sessionPersistenceUi.test.mjs](./packages/react/test/sessionPersistenceUi.test.mjs) (`+1` test): `PageProbe` `projectKey` forwarding, project isolation (`alpha-app` vs `beta-app`), aur `persistence: false` semantics.
   - [e2e/persistence-lifecycle.spec.ts](./e2e/persistence-lifecycle.spec.ts) *(new, 4 specs)*: Chromium mein `BUG-05` DOM node replacement across reload + edit/delete/undo/redo, marquee group `groupName` persistence across reload, corrupt storage/expired TTL/`QuotaExceededError` recovery, aur React `<StrictMode>` mein dynamic `projectKey` + `persistence` prop switching isolation.

### 3. Changed & Added Files
- [packages/core/src/annotations.ts](./packages/core/src/annotations.ts)
- [packages/core/src/index.ts](./packages/core/src/index.ts)
- [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx)
- [packages/core/test/annotations.test.mjs](./packages/core/test/annotations.test.mjs)
- [packages/core/test/sessionPersistence.test.mjs](./packages/core/test/sessionPersistence.test.mjs)
- [packages/react/test/sessionPersistenceUi.test.mjs](./packages/react/test/sessionPersistenceUi.test.mjs)
- [e2e/persistence-lifecycle.spec.ts](./e2e/persistence-lifecycle.spec.ts) *(new)*

### 4. Before / After Evidence & Commands Run

| Command | Exit Code | Output / Counts | Notes |
|---|---|---|---|
| `pnpm exec turbo build typecheck lint test --force` | `0` | **`18/18` tasks PASS** (0 cached): build (`5/5`), typecheck (`5/5`), lint (`5/5`, `0` errors / `4` pre-existing warnings), node tests (**`108/108` PASS** — `core`: `49/49`, `cli`: `8/8`, `react`: `51/51`) | Baseline `104/104` se `+4` naye Phase 04 unit tests added & passing |
| `pnpm exec eslint playwright.config.ts e2e/` | `0` | `0` errors, `0` warnings | Clean E2E lint across `baseline`, `strictmode-animations`, aur `persistence-lifecycle` |
| `pnpm exec playwright test e2e/persistence-lifecycle.spec.ts` | `0` | **`4/4` PASS** (`15.4s`) | Real Chromium mein `BUG-05`, group reload, corrupt/TTL/quota, aur dynamic `projectKey`/`persistence` verified |
| `pnpm test:e2e` (Full Chromium suite) | `1` | **Before:** `5/9` pass. **After:** **`9/13` PASS**, **`4` failed** (`BUG-04` Phase 06, `BUG-03` Phase 07, `SSR` Phase 06, `Mobile 375px` Phase 09) | Zero regressions; remaining `4` failures tracked baseline bugs hain |

### 5. Phase 04 Acceptance Checklist
- [x] Restored `"el-1"` kisi naye ya unrelated replaced DOM element par resolve nahi hota (`BUG-05` fixed & verified in core + Chromium E2E).
- [x] Reload, corrupt JSON payloads, `QuotaExceededError`, aur TTL expiry bina host crash ke cleanly handle hote hain.
- [x] Dynamic `projectKey` aur `persistence` transitions cross-project state leakage rokte hain (`projectKey` properly forwarded).
- [x] Undo/redo, group annotations (`kind: "area"` + `groupName`), `hidden` visibility, non-contiguous numbering, aur `v0`->`v1` storage schema compatibility intact hain.

### 6. Next Phase
- **Phase 05 — Bridge synchronization and local reader authentication (P1, BUG-07 & security gap)** *(Completed below)*.

---

## Phase 05 — Bridge synchronization and local reader authentication (P1, BUG-07 & security gap)

**Status:** **PASS**

### 1. Root Cause (`BUG-07` & Security Gap)
1. **Stale Bridge Snapshots (`BUG-07`):** [PageProbe.tsx](./packages/react/src/PageProbe.tsx) mein `syncBridgeSnapshot(previous, next)` sirf `previous.length === 0 && next.length > 0` par snapshot send karta tha aur `next.length === 0` par clear karta tha. Agar user `#1` aur `#2` banane ke baad `#2` delete/undo karta (`2 -> 1`), toh bridge ke paas purana deleted `#2` snapshot stale rehta tha. Iske alawa `saveAnnotation` edit aur `kind: "area"` group annotations ke liye bridge sync trigger hi nahi karta tha, bridge reconnect par active snapshot push nahi hota tha, aur async requests out-of-order overwrite ho sakti thin.
2. **Origin-Bound Session Token Blocking Local Readers:** [packages/cli/src/index.ts](./packages/cli/src/index.ts) mein `session.origin !== origin` check `/api/snapshot` aur `/api/diagnostics` `GET` routes par bhi enforce hota tha. Browser ne allowlisted `Origin` ke saath pair kiya hota tha jabki local CLI/agent readers bina `Origin` header (`origin === undefined`) ke request bhejte hain, jisse browser session token ke saath bhi unhein `401 Invalid or expired session` milta tha.
3. **Concurrent Server Write Race:** `handleRequest` mein `POST /api/snapshot` ke `await readJson(request)` ke dauran event loop yield hone se ek purana slow chunked `POST` apne baad aaye fast `DELETE /api/snapshot` ya naye `POST` ko overwrite kar sakta tha.

### 2. Implementation Summary (Phase 05 Only)
1. **Serialized Coalescing Snapshot Synchronizer ([packages/core/src/bridge.ts](./packages/core/src/bridge.ts), [packages/core/src/index.ts](./packages/core/src/index.ts)):**
   - `BridgeSnapshotSyncOptions`, `BridgeSnapshotSynchronizer`, aur `createBridgeSnapshotSynchronizer(bridge, onError)` add karke `@pageprobe/core` se export kiye gaye.
   - Synchronizer single-flight serialization + latest-state coalescing implement karta hai (ek samay par ek hi write/clear in-flight hoti hai; beech ke updates latest target par coalesce hote hain), `dispose()` par late callbacks suppress karta hai, `onSuccess` error handling ko bridge write dedupe state se isolate karta hai, aur write fail hone par dedupe reset karta hai taki retry/reconnect cleanly chal sake.
2. **Full Lifecycle Snapshot Synchronization in React ([packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx)):**
   - `findLatestAnnotationSnapshot(annotations)` add kiya gaya (newest snapshot-bearing annotation se valid `ElementSnapshot` resolve karta hai).
   - `[bridge]` effect mein dedicated `synchronizerRef` lifecycle aur bridge attach/reconnect par immediate `sync(initialSnapshot, { force: true })` wire kiya gaya (stale `deliveryScope` ref removed).
   - `syncBridgeSnapshot(previous, next, options)` ko create (element & `area` group), edit (`store.update`), `onRemove`, `handleUndo`, `handleRedo`, `handleClear`, `handleDeleteSession`, aur dynamic `projectKey`/`persistence` scope transitions par wire kiya gaya; jab koi snapshot-bearing annotation nahi bachti tab `clearSnapshots()` execute hota hai.
3. **Separated Read-Only Local Reader Auth & Write Sequencing ([packages/cli/src/index.ts](./packages/cli/src/index.ts)):**
   - `BridgeOptions` par optional `readToken` aur `readTokenTtlMs` (default `60` minutes) add kiye gaye with cryptographic format validation, `readToken !== pairingToken` guard, aur CLI startup par `Reader token (valid for 60 minutes, read-only): <readToken>` `stderr` par print hota hai.
   - `readToken` strictly read-only (`GET /api/snapshot`, `GET /api/diagnostics` only — `POST`/`DELETE` -> `403`, `/api/pair` -> `401`), strictly non-browser (`Origin !== undefined` -> `403`, bina CORS broaden kiye aur bina `Origin` spoofing ke), independent `readExpiresAt` TTL (`401`), aur dedicated `readerRequests` rate limit (`429`) enforce karta hai; expired sessions `removeExpiredSessions(now)` se filter hoti hain taki stale data kabhi na laute.
   - `Session.nextMutationSeq`/`lastAppliedSnapshotSeq` aur global `nextBridgeSnapshotSeq`/`lastAppliedBridgeSnapshotSeq` add karke `POST /api/snapshot` vs `DELETE /api/snapshot` concurrent ordering lock ki gayi taki slow chunked `POST` kabhi newer `DELETE` ya `POST` ko overwrite na kar sake.
4. **Redaction & Docs Hygiene ([packages/core/src/feedbackExport.ts](./packages/core/src/feedbackExport.ts), [docs/API.md](./docs/API.md), [docs/FEATURES.md](./docs/FEATURES.md), [CHANGELOG.md](./CHANGELOG.md)):**
   - `credentialPairPattern` mein `read_token`, `pairing_token`, `session_token` (`readToken`, `pairingToken`, `sessionToken`) patterns add kiye gaye.
   - `docs/API.md`, `docs/FEATURES.md`, aur `CHANGELOG.md` ko updated bridge auth aur snapshot synchronization contract ke saath align kiya gaya.
5. **Regression Tests Added:**
   - [packages/core/test/resilience.test.mjs](./packages/core/test/resilience.test.mjs) (`+2` tests): single-flight serialization/coalescing, `2 -> 1` fallback, empty clearing, write-error retry recovery, `onSuccess` error isolation, aur `dispose()` guard.
   - [packages/cli/test/bridge.test.mjs](./packages/cli/test/bridge.test.mjs) (`+3` tests): local `readToken` read + `DELETE` clear behavior, write/delete/pair/`Origin`/expiry rejections (`403`/`401`), expired session filtering, dedicated `readerRequests` rate limit (`429`), aur slow chunked `POST` vs fast `DELETE` race protection.
   - [e2e/bridge-sync.spec.ts](./e2e/bridge-sync.spec.ts) *(new, 2 Chromium specs)*: real CLI bridge + React StrictMode app mein create `#1` -> `#2` -> edit `#2` -> undo edit -> undo `#2` (`BUG-07` reverts to `#1`) -> redo `#2` -> delete `#2` -> marquee group create -> clear all -> disconnect/offline annotate/reconnect sync + `readToken` security checks (`401`/`403`), bearer redaction, aur copied Markdown export mein zero credential leakage.

### 3. Changed & Added Files
- [packages/core/src/bridge.ts](./packages/core/src/bridge.ts)
- [packages/core/src/feedbackExport.ts](./packages/core/src/feedbackExport.ts)
- [packages/core/src/index.ts](./packages/core/src/index.ts)
- [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx)
- [packages/cli/src/index.ts](./packages/cli/src/index.ts)
- [packages/core/test/resilience.test.mjs](./packages/core/test/resilience.test.mjs)
- [packages/cli/test/bridge.test.mjs](./packages/cli/test/bridge.test.mjs)
- [e2e/bridge-sync.spec.ts](./e2e/bridge-sync.spec.ts) *(new)*
- [docs/API.md](./docs/API.md)
- [docs/FEATURES.md](./docs/FEATURES.md)
- [CHANGELOG.md](./CHANGELOG.md)

### 4. Before / After Evidence & Commands Run

| Command | Exit Code | Output / Counts | Notes |
|---|---|---|---|
| `pnpm exec turbo build typecheck lint test --force` | `0` | **`18/18` tasks PASS** (0 cached): build (`5/5`), typecheck (`5/5`), lint (`5/5`, `0` errors / `4` pre-existing warnings), node tests (**`113/113` PASS** — `core`: `51/51`, `cli`: `11/11`, `react`: `51/51`) | Baseline `108/108` se `+5` naye Phase 05 unit/integration tests added & passing |
| `pnpm exec eslint playwright.config.ts e2e/` | `0` | `0` errors, `0` warnings | Clean lint including `e2e/bridge-sync.spec.ts` |
| `pnpm exec playwright test e2e/bridge-sync.spec.ts && pnpm exec playwright test -g "Bridge pairing" e2e/baseline.spec.ts` | `0` | **`2/2` + `1/1` PASS** | Real Chromium + spawned `@pageprobe/cli` bridge server par `BUG-07` & local `readToken` security verified |
| `pnpm test:e2e` (Full Chromium suite) | `1` | **Before:** `9/13` pass. **After:** **`11/15` PASS**, **`4` failed** (`BUG-04` Phase 06, `BUG-03` Phase 07, `SSR` Phase 06, `Mobile 375px` Phase 09) | Zero regressions; sabhi remaining failures tracked future phase baseline bugs hain |

### 5. Phase 05 Acceptance Checklist
- [x] Latest bridge snapshot create (single & area/group), edit, delete, undo, redo, clear, session scope change, aur reconnect ke saath synchronized rehta hai (`BUG-07` fixed); empty state `DELETE /api/snapshot` se stale data clear karta hai.
- [x] Client coalescing synchronizer aur server mutation sequence numbers out-of-order concurrent requests aur slow chunked overwrites ko rokte hain.
- [x] Authenticated non-browser `readToken` origin-bound browser `sessionToken` se cleanly separated hai: valid local reader snapshot & diagnostics `200 OK` padh sakta hai lekin write/delete/pair (`403`/`401`), browser `Origin` use (`403`), expired tokens (`401`), rate excess (`429`), aur unauthorized/mismatched-origin calls fail hote hain.
- [x] Loopback binding (`127.0.0.1`), `Host` check, strict CORS allowlist, TTL, rate limits, `32 KiB` body limit, `64 KiB` budget, aur token/URL redaction intact hain; exported browser Markdown/JSON aur diagnostics mein credentials leak nahi hote.

### 6. Next Phase
- **Phase 06 — UI isolation and SSR (P1, BUG-04; audit SSR gap)** *(Completed below)*.

---

## Phase 06 — UI isolation and SSR (P1, BUG-04; audit SSR gap)

**Status:** **PASS**

### 1. Root Cause (`BUG-04` & SSR Gap)
1. **Host CSS Leakage in `InspectToolbar` (`BUG-04`):** `HoverInspector`, `AnnotationLayer`, `SettingsPanel`, `ClearDialog`, `AnnotationPanel`, aur `ExportFallbackDialog` pehle hi `<ShadowOverlay>` (`data-pageprobe-ui=""`, `:host { all: initial; ... }`) ke andar render ho rahe the, lekin [InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx) seedhe host light DOM mein render hota tha. Is wajah se host rules jaise `button { font-size: 28px !important; letter-spacing: 5px !important; }` aur inherited page typography/text-shadow overrides toolbar buttons par leak ho jaate the, aur `PageProbe` ko light DOM mein `<style data-pageprobe-ui="">{designTokens}</style>` inject karna padta tha.
2. **SSR Markup & Hydration Gap:** [PageProbe.tsx](./packages/react/src/PageProbe.tsx) mein `PageProbe` SSR (`renderToString` / `renderToStaticMarkup`) ke dauran hi `ActivePageProbe` render kar deta tha, jisse `enabled={true}` server HTML mein **`29,259` bytes** inspector toolbar/styles markup emit hota tha jabki `enabled={false}` par `0` bytes emit hote the — aur client portals ke saath hydration mismatch ka risk rehta tha.

### 2. Implementation Summary (Phase 06 Only)
1. **Toolbar Shadow DOM Isolation & Protected Inherited Styles ([packages/react/src/InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx), [packages/react/src/inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts), [packages/react/src/useToolbarPosition.ts](./packages/react/src/useToolbarPosition.ts)):**
   - `InspectToolbar` ko DOM environment mein `<ShadowOverlay appearance={appearance} zIndex={2147483647} styles={isolatedToolbarStyles}>` ke andar wrap kiya gaya (`InspectToolbar` -> `<ShadowOverlay>` -> `<InspectToolbarInner>`), taki `InspectToolbarInner` ki initial mount/layout effects (`useToolbarPosition` ResizeObserver/reclamp aur `useToolbarTransition` `--pp-tools-width`/`inert`) tabhi chalein jab open `ShadowRoot` aur refs ready hon. Non-DOM Node SSR unit tests (`typeof document === "undefined"`) mein local `<style>{toolbarStyles}</style>` fallback intact rakha gaya.
   - [inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts) mein `:host { pointer-events: none; }` ke andar toolbar ko interactive rakhne ke liye `pointer-events: auto;` add kiya gaya aur `.pp-inspect-toolbar`, `:is(div, span)`, aur `button` par explicit typography/spacing/text-shadow guards (`font`, `letter-spacing: normal`, `word-spacing: normal`, `text-transform: none`, `text-shadow: none`, `white-space`) harden kiye gaye.
   - Shadow DOM ke andar focus detection aur restoration ko `getActiveElementInRoot` / `getDeepActiveElement` se ShadowRoot-aware banaya gaya (`ToolbarButton` `onMouseDown`, `setInspection` `Alt+Shift+I` -> `Escape` focus return, aur launcher collapse focus movement). `useToolbarPosition` ko `onLostPointerCapture` forward karne ke liye update kiya gaya kyunki `lostpointercapture` Shadow DOM boundary ke bahar compose nahi hota.
   - `ShadowOverlay` host (`data-pageprobe-ui=""`) aur toolbar (`data-pageprobe-ui`) `inspectionTargetFromEvent` / `isInspectorUI` ke composed-path + ShadowRoot host checks ke zariye inspect hit-testing se excluded hain, aur toolbar anchors (`SettingsPanel`, `ClearDialog`, `AnnotationPanel`) viewport coordinates aur `composedPath()` ke saath cleanly work karte hain.
2. **Client-Mount SSR Gate & Light-DOM Token Style Removal ([packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx)):**
   - `PageProbe` mein `hasMounted` (`useState(false)` + `useEffect(() => setHasMounted(true), [])`) gate lagaya gaya: `enabled && hasMounted` true hone par hi `ActivePageProbe` mount hota hai. Server rendering aur initial client hydration pass par `PageProbe` zero inspector markup emit karta hai aur host `{children}` ko bina kisi hydration mismatch ke preserve karta hai (`enabled={false}` hamesha inert rehta hai).
   - Ab toolbar, overlays, popovers, aur dialogs sabhi apne-apne `<ShadowOverlay>` mein `designTokens` embed karte hain, isliye `ActivePageProbe` se light-DOM `<style data-pageprobe-ui="">{designTokens}</style>` injection hata diya gaya.
3. **Documentation & Regression Tests Updated:**
   - [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/FEATURES.md](./docs/FEATURES.md), aur [CHANGELOG.md](./CHANGELOG.md) mein Shadow DOM toolbar isolation, SSR client-mount gating, aur browser top-layer limitations (`<dialog>.showModal()`, `[popover]`, fullscreen elements painting above `2147483646`/`2147483647` hosts) document kiye gaye.
   - Unit tests [annotationsUi.test.mjs](./packages/react/test/annotationsUi.test.mjs), [settingsPanel.test.mjs](./packages/react/test/settingsPanel.test.mjs), aur [sessionPersistenceUi.test.mjs](./packages/react/test/sessionPersistenceUi.test.mjs) ko zero-inspector-markup SSR expectations aur `<ShadowOverlay><InspectToolbarInner` + CSS isolation checks ke liye update kiya gaya.
   - [e2e/ui-isolation-ssr.spec.ts](./e2e/ui-isolation-ssr.spec.ts) *(new, 4 Chromium specs)* add ki gayi: hostile global CSS (`*`, `html, body`, `button` `!important` overrides) immunity across toolbar + `SettingsPanel`, Shadow DOM pointer-capture drag + keyboard focus restoration + hover-inspect exclusion, real React 19 `renderToString` + Chromium `hydrateRoot` (`enabled={true}` & `enabled={false}`) with `0` hydration warnings/errors, aur `examples/react-vite/dist` production build exclusion verification (`import.meta.env.DEV`).
   - [e2e/baseline.spec.ts](./e2e/baseline.spec.ts) (`BUG-04` `exact: true` aur mobile ShadowRoot lookup), [e2e/persistence-lifecycle.spec.ts](./e2e/persistence-lifecycle.spec.ts), aur [e2e/strictmode-animations.spec.ts](./e2e/strictmode-animations.spec.ts) mein ShadowOverlay-portaled toolbar locators update kiye gaye.

### 3. Changed & Added Files
- [packages/react/src/InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx)
- [packages/react/src/inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts)
- [packages/react/src/useToolbarPosition.ts](./packages/react/src/useToolbarPosition.ts)
- [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx)
- [packages/react/test/annotationsUi.test.mjs](./packages/react/test/annotationsUi.test.mjs)
- [packages/react/test/settingsPanel.test.mjs](./packages/react/test/settingsPanel.test.mjs)
- [packages/react/test/sessionPersistenceUi.test.mjs](./packages/react/test/sessionPersistenceUi.test.mjs)
- [e2e/ui-isolation-ssr.spec.ts](./e2e/ui-isolation-ssr.spec.ts) *(new)*
- [e2e/baseline.spec.ts](./e2e/baseline.spec.ts)
- [e2e/persistence-lifecycle.spec.ts](./e2e/persistence-lifecycle.spec.ts)
- [e2e/strictmode-animations.spec.ts](./e2e/strictmode-animations.spec.ts)
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [docs/FEATURES.md](./docs/FEATURES.md)
- [CHANGELOG.md](./CHANGELOG.md)

### 4. Before / After Evidence & Commands Run

| Command | Exit Code | Output / Counts | Notes |
|---|---|---|---|
| `pnpm exec turbo build typecheck lint test --force` | `0` | **`18/18` tasks PASS** (0 cached): build (`5/5`), typecheck (`5/5`), lint (`5/5`, `0` errors / `4` pre-existing warnings), node tests (**`113/113` PASS** — `core`: `51/51`, `cli`: `11/11`, `react`: `51/51`) | Full workspace build, Vite dist build, lint, aur unit suite clean |
| `pnpm exec eslint playwright.config.ts e2e/` | `0` | `0` errors, `0` warnings | Clean lint including `e2e/ui-isolation-ssr.spec.ts` |
| `pnpm exec playwright test e2e/ui-isolation-ssr.spec.ts && pnpm exec playwright test -g "BUG-04\|SSR" e2e/baseline.spec.ts` | `0` | **`4/4` + `2/2` PASS** | Shadow DOM UI isolation, pointer capture, focus restoration, inspect exclusion, React 19 `renderToString` + `hydrateRoot`, aur Vite prod exclusion verified |
| `pnpm test:e2e` (Full Chromium suite) | `1` | **Before:** `11/15` pass. **After:** **`17/19` PASS**, **`2` failed** (`BUG-03` Phase 07 `[500.23px drift]`, `Mobile 375px` Phase 09 `[Settings & Copy Prompt clipped]`) | Phase 06 ke baad zero regressions; sirf Phases 07 aur 09 ke expected baseline failures bache hain |

### 5. Limitations Reported Honestly
- **Next.js App Unavailable:** Workspace mein [apps/web](./apps/web) abhi ek placeholder directory (`README.md` only) hai jisme `next` package installed nahi hai. Isliye Next.js CLI server test directly run nahi ho saka; iske badle React 19 `renderToString` + Chromium `hydrateRoot` ke saath actual zero-markup SSR aur mismatch-free client hydration end-to-end verify kiya gaya.
- **Browsers:** Chromium (`/usr/bin/google-chrome-stable`) par sabhi browser checks verified hain; `Firefox` aur `WebKit` locally unavailable hain.

### 6. Phase 06 Acceptance Checklist
- [x] Toolbar open `ShadowOverlay` (`2147483647`) ke andar isolated hai; hostile global CSS overrides (`*`, `html, body`, `button` `!important`) toolbar ya anchored dialogs ke computed styles alter nahi karte (`BUG-04` fixed).
- [x] Composed event paths, ShadowRoot-safe focus/restore (`Alt+Shift+I` / `Escape` / collapse / `onMouseDown`), pointer-capture drag (`onLostPointerCapture` incl.), toolbar anchors (`SettingsPanel`/`ClearDialog`/`AnnotationPanel`), aur inspection exclusion verified hain.
- [x] `<PageProbe enabled />` client mount (`useEffect`) tak gate hota hai, jisse SSR zero inspector markup emit karta hai, host `{children}` aur `enabled={false}` preserve hote hain, aur React 19 `hydrateRoot` par zero warnings aati hain.
- [x] Vite production bundle (`examples/react-vite/dist/assets/*.js`) `import.meta.env.DEV` integration se Visor runtime code ko completely exclude karta hai.
- [x] Top-layer browser elements (`<dialog>.showModal()`, `[popover]`, fullscreen) ke `2147483646`/`2147483647` z-index limits docs mein cleanly documented hain.

### 7. Next Phase
- **Phase 07 — Toolbar position and shortcuts (P1, BUG-03/06)** (edge-aware anchored corner positioning `<=2px`, avoid resize-observer jump during animations, Space exit & scoped undo/redo without stealing host input).
- **Status:** Waiting for user approval before starting Phase 07.
