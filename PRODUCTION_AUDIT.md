# Visor (PageProbe) — Production-Level Audit & End-to-End Test Report

> **Language:** Hinglish (Hindi in Roman Script + standard English engineering terms)\
> **Audit Scope:** Complete static + dynamic production audit, package installation, SSR, bundle analysis, security review, UI/UX verification, aur real headless Google Chrome (CDP) end-to-end testing.\
> **Non-Modification Guarantee:** Audit ke dauran repository ka koi bhi application source code, dependency, ya config file modify nahi ki gayi hai. Sirf yeh `PRODUCTION_AUDIT.md` report create ki gayi hai.

---

## 1. Executive Summary

**Visor (package namespace `@pageprobe/*`)** ek local-development UI inspection, multi-element annotation, animation pause/resume, aur AI-ready feedback export toolkit hai jisme 4 workspace packages (`@pageprobe/protocol`, `@pageprobe/core`, `@pageprobe/cli`, `@pageprobe/react`) aur ek `examples/react-vite` demo app shaamil hain.

Architecture ka base kaafi thoughtful aur security-conscious hai — especially local HTTP bridge (`127.0.0.1` loopback binding, SHA-256 hashed pairing/session tokens, origin checks, credential/URL redaction), Shadow DOM dialog isolation (`ShadowOverlay`), versioned persistence (`v1`), aur batched `GeometryScheduler`.

Lekin real headless Chrome E2E testing, tarball packaging check, SSR test, aur deep static code review ne **serious production blockers (P0 aur P1)** expose kiye hain jo static unit tests (`98/98 pass`) mein pakad mein nahi aaye the:

1. **[P0] Animation Pause/Resume React `<StrictMode>` mein bilkul kaam nahi karta:** `PageProbe.tsx` ref mein banaya gaya `AnimationPauseController` StrictMode ke double-effect cleanup mein permanently `disposed = true` ho jaata hai. Chrome mein real mouse click karne par bhi button state `"false"` hi rehta hai aur running CSS animations pause nahi hotin.
2. **[P0] npm Package Tarballs mein `.turbo` logs, `src/`, `test/`, aur stale/orphan build files leak ho rahi hain + `"private": true` set hai:** `packages/*/package.json` mein `"files"` field nahi hai aur `"build"` script `dist/` clean nahi karti. `@pageprobe/react` ke tarball mein purani refactor files (`bridge.js`, `client.js`, `diagnostics.js`, `inspectionGeometry.js`) aur `.turbo/*.log` ship ho rahe hain.
3. **[P1] Floating Toolbar Top-Left / Bottom-Left corner par collapse karte waqt 500px jump karta hai:** Toolbar hamesha `right`/`bottom` offset par anchored hai. Chrome mein Top-Left preset (`left: 20px`) par collapse karne par launcher `left: 520px` par jump kar jaata hai.
4. **[P1] `InspectToolbar` Shadow DOM ke andar nahi hai:** Host app ki global CSS (`!important` font-size/letter-spacing rules) directly toolbar buttons mein leak ho jaati hai (Chrome mein `fontSize: 28px` aur `letterSpacing: 5px` verified).
5. **[P1] Bridge ka origin-bound session token non-browser MCP/CLI readers ko block karta hai + Snapshot sync delete/edit ke baad stale rehta hai:** Plus `SettingsPanel` closed state CSS override (`visibility: visible`), Settings Integrations tab ke hint descriptions clip hone, mobile (`375px`) par toolbar controls overflow hone, keyboard `Space` shortcut missing hone, aur active bundle mein `motion` library ka `~136.7 KB` overhead jaise high/medium issues maujood hain.

**Overall Readiness:** Public npm release ya external production-ready tooling ke liye abhi **NOT READY (P0/P1 fixes required)**.

---

## 2. Current Project Status

### 2.1 Repository & Package Inventory

| Workspace Package | Path | Version | Private Flag | Build Artifact Size (`dist/`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `@pageprobe/protocol` | [packages/protocol](./packages/protocol/package.json) | `0.1.0` | `true` | `3.50 KiB` raw (`2.02 KiB` gz) | Implemented |
| `@pageprobe/core` | [packages/core](./packages/core/package.json) | `0.1.0` | `true` | `310.89 KiB` raw (`74.26 KiB` gz) | Implemented |
| `@pageprobe/cli` | [packages/cli](./packages/cli/package.json) | `0.1.0` | `true` | `34.63 KiB` raw (`10.14 KiB` gz) | Implemented |
| `@pageprobe/react` | [packages/react](./packages/react/package.json) | `0.1.0` | `true` | `611.18 KiB` raw (`151.39 KiB` gz) | Implemented (with stale `dist/` files) |
| Demo App | [examples/react-vite](./examples/react-vite/package.json) | `0.1.0` | `true` | `225.25 KiB` raw (`70.25 KiB` gz) prod | Implemented (React 19 + StrictMode) |
| Web Site | [apps/web](./apps/web/README.md) | — | — | N/A | Placeholder (`README.md` only) |

### 2.2 Automated Checks & Environment Coverage

- **Node / Package Manager:** Node `v26.13.1`, pnpm `12.23.0` (consumer test) / `9.12.3` lockfile, Turborepo workspace build.
- **`pnpm turbo build typecheck test lint --force`:** Exit code `0` — 13 tasks passed.
  - `@pageprobe/core` unit/DOM tests (`test/*.test.mjs`): **42 / 42 Passed** (`154.9 ms`)
  - `@pageprobe/cli` bridge tests (`test/*.test.mjs`): **7 / 7 Passed** (`218.4 ms`)
  - `@pageprobe/react` UI/hook tests (`test/*.test.mjs`): **49 / 49 Passed** (`2470.5 ms`)
  - **Total Checked-In Tests:** **98 / 98 Passed**
- **`pnpm lint`:** `0` package lint tasks executed — repository mein koi ESLint ya linter configuration exist nahi karti.
- **`pnpm audit --json` & `--dev --json`:** **0 known vulnerabilities** (`192` prod + `91` dev dependencies scanned).
- **Clean Consumer Install & TypeScript Check:** Packed `.tgz` tarballs offline consumer project mein `pnpm.overrides` ke saath cleanly install hue (`269 ms`); `tsc --noEmit --strict --module NodeNext --skipLibCheck` pass hua (Note: consumer mein `@types/react` missing hone par without `--skipLibCheck` `TS7016` aata hai jo normal peer-type behavior hai, lekin `@pageprobe/react` `peerDependencies` mein `@types/react` optional ya documented nahi hai).
- **Browser Testing Environment & Limitations:**
  - **Available:** `/usr/bin/google-chrome-stable` (`Google Chrome 158.0.8127.88` via headless CDP + Node 26 WebSocket).
  - **Unavailable / Blocked:** Playwright, Mozilla Firefox, aur Safari/WebKit binaries is Linux environment mein installed nahi hain; multi-React version matrix (React 18 vs 19) aur real Windows/macOS DPI/touch hardware test nahi ho sake.

---

## 3. Feature-wise Testing Results

Har test case ke aage verification method aur actual result (`PASS`, `FAIL`, `PARTIAL`, `BLOCKED`, `PENDING`) diya gaya hai.

| Feature Area | Test Scenario & Edge Cases Verified | Result | Evidence / Notes |
| :--- | :--- | :--- | :--- |
| **Installation & Production Exclusion** | Workspace build, clean `.tgz` consumer install, `vite preview` prod build mein Visor exclusion | **PARTIAL** | Prod `vite preview` par `[data-pageprobe-ui]` = `0`, zero Visor code (`PASS`). Tarball mein `.turbo/` logs, `src/`, `test/`, aur stale `dist/` files leak ho rahi hain (`FAIL`). |
| **SSR Safety** | `renderToString(<PageProbe enabled={false} />)` & `enabled={true}` | **PARTIAL** | Crash nahi hota (`PASS`). Lekin `enabled={true}` server HTML mein **29,259 bytes** inline `<style>` + toolbar render kar deta hai (`FAIL` — SSR hydration risk). |
| **Floating Toolbar & Launcher** | 48px launcher mount, expand (`549×54px`), grip/arrow move, reload persistence, corner presets | **FAIL** | Bottom-right par expand/collapse cleanly kaam karta hai (`PASS`). Top-Left corner par collapse karte hi launcher `left: 20px` se `left: 520px` par **500px jump** karta hai (`FAIL`). |
| **Inspect Mode & Hover Outline** | Toggle Inspect (`aria-pressed="true"`), Shadow DOM `.pp-inspection-outline` exact bounds (`174×42px`), tooltip metrics | **PASS** | Headless Chrome mein `.primary-button` hover par Shadow DOM outline exact match hui aur tooltip dimensions/radius/padding dikhe. |
| **Single-Element Selection** | Click intercepts host button action, popover open, comment + High priority save, `onSnapshot` callback | **PASS** | Host action intercept hua, annotation #1 save hui, marker count `1` aur demo page `<pre>` snapshot update hua. |
| **Multi-Element & Drag Selection** | Hold-and-drag marquee across `.actions`, nested dedupe, group name (`CTA row`), members list, limit 50 | **PARTIAL** | Atomic controls (`.actions` ke buttons) cleanly group hue (`PASS`). Lekin `h1`/`p` par `allowPartial=false` ki wajah se 90% cover karne par bhi drag selection `0` elements return karta hai (`FAIL` UX edge case). |
| **Annotation Editing, Delete & Panel** | Edit comment, Priority pills, `AnnotationPanel` counts/summary/rows, Jump scroll, Clear dialog | **PASS** | Panel open (`pp-panel-dialog`), summary string, Clear dialog confirm (unit tests + Chrome probe verified). |
| **Undo / Redo & Shortcuts** | Toolbar Undo/Redo buttons, `Escape`, `Alt+Shift+I`, **`Space` to exit Inspect**, **`Ctrl+Z` when Inspect OFF** | **PARTIAL** | Undo (`2 -> 1`) / Redo (`1 -> 2`) buttons kaam karte hain (`PASS`). `Space` key handler code mein missing hai (`FAIL`). `Ctrl+Z` jab Inspect OFF ho tab kaam nahi karta (`FAIL`). |
| **Session Persistence** | `sessionStorage`/`localStorage` `v1` save, page reload restore, corruption/quota fallback, TTL | **PARTIAL** | Reload restore unit tests + Chrome state checks (`PASS`). Lekin `LiveElementRegistry` reload ke baad `nextKey = 1` se shuru karta hai jisse `refKey` collision bug possible hai (`FAIL`). |
| **Animation Pause / Resume** | CSS `@keyframes` & `<video>` pause/resume via toolbar button | **FAIL** | Headless Chrome mein `examples/react-vite` (`<StrictMode>`) par real click ke baad bhi `@keyframes auditSpin` **`"running"` hi raha** aur `aria-pressed` `"false"` raha (`disposed = true` P0 bug). Unit test without StrictMode `PASS`. |
| **Outline Visibility (Show / Hide)** | Global Eye toggle, per-annotation Hide toggle, hidden count, Settings `Show hidden` | **PASS** | Unit tests (`outlineVisibility.test.mjs`) + UI controls verified; hidden annotations export mein preserve rehti hain. |
| **AI Context Export & Copy Feedback** | Markdown/JSON generation, custom template, Clipboard copy, secret/token redaction (`token=sk-secret-...`) | **PASS** | Chrome clipboard mein `1,046` chars Markdown `v1` export mila aur injected secret redaction verify hua. |
| **Settings Panel & Themes** | 3 tabs, Light/Dark theme switching (`data-theme="dark"`), JSON export/import, `__proto__` reject | **FAIL** | Dark mode + `__proto__` rejection `PASS`. Lekin Integrations tab ke sabhi 4 hint `<small>` texts clip ho rahe hain aur closed panel `visibility: visible` rehta hai (`FAIL`). |
| **Local HTTP Bridge & Diagnostics** | Pairing token exchange, `401` unauth reject, console error & failed fetch (`http://127.0.0.1:4149/fail?secret=xyz#h`) capture & URL redaction | **PARTIAL** | Bridge pairing, `401`, console/fetch redaction Chrome mein `PASS`. Non-browser client without `Origin` header (`401`) aur `syncBridgeSnapshot` stale snapshot on delete (`FAIL`). |
| **Disabled Placeholders / Future Work** | Toolbar `Preview` button, Popover `Attach screenshot` button, MCP stdio server, non-React adapters | **PENDING** | Intentionally disabled/placeholder or Roadmap `Planned P1`. |
| **Playwright / Firefox / WebKit** | Multi-browser automated E2E suite | **BLOCKED** | Playwright aur Firefox/WebKit binaries environment mein installed nahi hain. |

---

## 4. Identified Bugs (With File Paths & Line Numbers)

### BUG-01 [P0 — Critical]: Animation Pause/Resume React `<StrictMode>` mein completely dead hai

- **Location:**
  - [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx#L152-L163)
  - [packages/core/src/animationControl.ts](./packages/core/src/animationControl.ts#L153-L463)
- **Root Cause:** `PageProbe.tsx` lines 152–160 ek `useRef` (`animationControllerRef`) mein `createAnimationPauseController()` ko render ke dauran create karta hai, aur line 163 par `useEffect(() => () => animationController.dispose(), [animationController])` chalata hai. `animationControl.ts` mein `dispose()` permanently `disposed = true` set kar deta hai. React `<StrictMode>` (jo [examples/react-vite/src/main.tsx](./examples/react-vite/src/main.tsx#L55), default Vite, aur Next.js dev mein on rehta hai) mount -> cleanup -> remount chalata hai. Cleanup ke baad remount par `animationControllerRef.current` wahi disposed instance reuse karta hai, aur `setPaused(true)` line 400 (`if (disposed || paused === nextPaused) return;`) silently return kar jaata hai. Same pattern line 162 (`liveElements.dispose()`) par bhi hai (luckily `liveElements` mein boolean `disposed` lock nahi hai, sirf maps clear hote hain).
- **Impact:** Visor sirf development mode tool hai aur almost sabhi modern React dev setups StrictMode use karte hain — un sab mein **"Pause website animations" feature 100% broken hai**. User ko koi error nahi dikhta, button click karne par bhi state change nahi hoti.
- **Supporting Evidence:** Headless Chrome mein `examples/react-vite` par real mouse click at `(891, 757)` (`Pause website animations`):
  - Before click: `pressed: "false"`, CSS `@keyframes auditSpin` `playState: ["running"]`
  - After click (`defaultPrevented: false`, `click` event fired on `<button>`): `pressed: "false"`, `playState: ["running"]` (zero effect).
- **Recommended Solution:** Ya toh `animationControl.ts` mein `dispose()` ke baad `setPaused()`/`reconcile()` re-activate hone layak lifecycle (`start()`/`stop()`) banayein (bina permanent `disposed` lock ke, jaise `geometryScheduler.ts` karta hai), ya `useEffect` ke andar controller recreate/rebind karein instead of ref-created disposable singleton.
- **Verification Criteria:** `<StrictMode>` enabled `examples/react-vite` par real browser mein `Pause website animations` click karne par `aria-pressed="true"`, label `"Resume website animations"`, aur running CSS animations `playState === "paused"` ho jayein, phir dobara click karne par `"running"` ho jayein.

---

### BUG-02 [P0 — Critical]: npm Package Tarballs mein `.turbo/*.log`, `src/`, `test/`, aur purani orphan `dist/` files ship ho rahi hain

- **Location:**
  - [packages/protocol/package.json](./packages/protocol/package.json)
  - [packages/core/package.json](./packages/core/package.json)
  - [packages/cli/package.json](./packages/cli/package.json)
  - [packages/react/package.json](./packages/react/package.json#L17-L22)
- **Root Cause:** Charon packages mein `"files"` whitelist array missing hai aur `"build"` script (`tsc -p tsconfig.json`) purana `dist/` delete kiye bina overwrite karti hai.
- **Impact:**
  1. `pnpm pack` karne par `.turbo/turbo-build.log`, `.turbo/turbo-test.log`, `tsconfig.json`, `src/`, `test/*.test.mjs`, aur `scripts/embed-tokens.mjs` package tarballs mein chale jaate hain (tarball bloat + local build log exposure).
  2. `@pageprobe/react/dist` mein purane refactor se bachi 4 orphan modules (`bridge.js`, `client.js`, `diagnostics.js`, `inspectionGeometry.js` + unki `.d.ts` & `.map` files) aaj bhi packed tarball (`package/dist/bridge.js`, etc.) mein ship ho rahi hain.
  3. Sabhi packages `"private": true` mark hain isliye npm par publish hi nahi ho sakte.
- **Supporting Evidence:** `tar -tzf pageprobe-react-0.1.0.tgz` output verified `package/.turbo/turbo-test.log`, `package/test/*.test.mjs`, `package/src/*.tsx`, aur `package/dist/bridge.js`, `package/dist/client.js`, `package/dist/diagnostics.js`, `package/dist/inspectionGeometry.js`.
- **Recommended Solution:** Har publishable package mein `"files": ["dist", "LICENSE", "README.md"]` add karein, build se pehle `dist/` clean karein (`rm -rf dist` ya Node script), aur purani orphan files delete karke clean rebuild chalayein.
- **Verification Criteria:** Fresh `pnpm build` ke baad `tar -tzf` sirf `package/dist/**`, `package/package.json`, aur `package/LICENSE` dikhaye; zero `.turbo/`, zero `test/`, zero `src/`, aur zero orphan JS files hon.

---

### BUG-03 [P1 — High]: Top-Left / Bottom-Left corner par Toolbar Collapse karte hi Launcher 500px right jump kar jaata hai

- **Location:**
  - [packages/react/src/InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx#L322)
  - [packages/react/src/toolbarPosition.ts](./packages/react/src/toolbarPosition.ts)
  - [packages/react/src/useToolbarPosition.ts](./packages/react/src/useToolbarPosition.ts#L47-L95)
- **Root Cause:** Toolbar CSS position hamesha `{ right, bottom }` coordinates mein store aur apply hoti hai. Jab user Settings mein `"Top left"` preset click karta hai (jab toolbar expanded aur `width = 549px` hai), toh `right` calculate hota hai `1280 - 20 - 549 = 711px`. Jab user toolbar collapse karta hai (`width = 48px`), `right: 711px` fixed rehta hai aur width left side se shrink hoti hai — jisse launcher `left: 20px` ki jagah `left: 520px` par screen ke beech mein latak jaata hai! Aur dobara expand karne par `ResizeObserver` har spring frame par `reclamp()` fire karta hai.
- **Impact:** Top-Left ya Bottom-Left corner par pin kiya hua toolbar collapse karne par expected corner mein nahi rehta aur UX jarring lagta hai.
- **Supporting Evidence:** Headless Chrome `cornerExpandTrace`:
  - `posTopLeftExpanded`: `{ left: 20, top: 8, right: 568, width: 549 }`
  - `posTopLeftCollapsed`: `{ left: 520, top: 14, width: 48 }` (500px drift!)
  - Re-expanding jumped back `left: 520 -> 20`.
- **Recommended Solution:** Anchor edge horizontal/vertical orientation ke hisaab se store karein (left-half mein ho toh `left` anchor, right-half mein ho toh `right` anchor; ya `preferredCorner` + edge-relative offset store karke expand/collapse ke dauran anchored corner ko stationary rakhein).
- **Verification Criteria:** Chrome mein Top-Left aur Bottom-Left presets par expand aur collapse dono states mein launcher ka outer corner (`left: ~8–20px`) ±2px ke andar stable rahe.

---

### BUG-04 [P1 — High]: `InspectToolbar` Shadow DOM mein isolated nahi hai — Host CSS `!important` leak ho jaata hai

- **Location:**
  - [packages/react/src/InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx#L321-L324)
  - [packages/react/src/inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts#L121-L137)
- **Root Cause:** Hover outline, AnnotationLayer, SettingsPanel, ClearDialog, AnnotationPanel, aur ExportFallbackDialog sab `<ShadowOverlay>` ke andar render hote hain, **lekin khud `InspectToolbar` (`<motion.div className="pp-inspect-toolbar">`) directly host document DOM mein mount hota hai**.
- **Impact:** Agar host application ya Tailwind/reset CSS `button { font-size: ... !important; padding: ... !important; letter-spacing: ... !important; }` lagati hai, toh toolbar buttons deform ho sakte hain.
- **Supporting Evidence:** Headless Chrome mein `button { font-size: 28px !important; letter-spacing: 5px !important; }` inject karne par:
  - `InspectToolbar` button computed styles: `fontSize: "28px"`, `letterSpacing: "5px"` (**Leaked!**)
  - `ShadowOverlay` inside Shadow DOM: `fontSize: "16px"` (**Protected!**)
- **Recommended Solution:** `InspectToolbar` ko bhi `<ShadowOverlay>` mein wrap karein (aur `useToolbarAnchoredDialog` mein `anchor` ref ke through shadow host ya inner toolbar element ka `getBoundingClientRect()` pass karein).
- **Verification Criteria:** Host stylesheet mein `* { font-size: 28px !important; color: red !important; }` dalne par bhi toolbar buttons aur tooltips ke computed styles unchanged rahein.

---

### BUG-05 [P1 — High]: `LiveElementRegistry` reload ke baad `refKey` (`el-1`, `el-2`...) collide kar sakta hai

- **Location:**
  - [packages/core/src/annotations.ts](./packages/core/src/annotations.ts#L341-L408)
- **Root Cause:** `createLiveElementRegistry()` hamesha `let nextKey = 1` se start hota hai (`register()` line 361: `key = "el-" + nextKey++`), chahe sessionStorage/localStorage se restored annotations mein pehle se `"el-1"`, `"el-2"` `refKey` maujood hon.
- **Impact:** Agar reloaded session ki Annotation #1 (`refKey: "el-1"`) temporarily detached ho (aur `detachedKeys` mein jaaye ya replace ho), aur user ek naya element annotate kare jo `"el-1"` key generate kare (`detachedKeys.delete("el-1")` + `keyToElement.set("el-1", newEl)`), toh `resolve(restoredAnnotation)` **purani annotation ko galti se naye element par map kar sakta hai** agar tagName match ho aur `id` empty ho (`!reference.locator.id` line 392).
- **Supporting Evidence:** Static trace of `annotations.ts` lines 347, 361, 364, 390–399 (`keyToElement` lookup SIRF `idMatches && tagMatches` check karta hai, full locator path ya DOM identity verify nahi karta).
- **Recommended Solution:** `createLiveElementRegistry()` mein `seedAnnotations` option pass karein taaki `nextKey` existing `el-N` maximum + 1 se start ho, ya unique session-scoped/random counter use karein.
- **Verification Criteria:** Unit test: `"el-1"` restored detached annotation ke baad naya `<button>` register karne par `"el-2"` mile aur purana `"el-1"` kisi naye `<button>` par resolve na ho.

---

### BUG-06 [P1 — High]: Documented Keyboard Shortcuts `Space` (exit Inspect) aur `Ctrl+Z` (outside Inspect) match nahi karte

- **Location:**
  - [packages/react/src/InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx#L282-L314)
  - [packages/react/src/InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx#L336)
  - [docs/FEATURES.md](./docs/FEATURES.md#L8)
- **Root Cause:**
  1. `Inspect` button ka `aria-description` aur `docs/FEATURES.md` kehte hain: *"In Inspect, use arrows to navigate, Enter to select, and Space to exit"*, lekin `handleInspectKey` (lines 282–292) sirf `Arrow*`, `Enter`, aur `Escape` handle karta hai — `Space` (`" "`) handle hi nahi hota. Headless Chrome test mein focused `Inspect` button par `Space` keydown se `aria-pressed` `"true"` hi raha.
  2. Line 300 par `Ctrl/Cmd + Z` aur `Redo` `isInspecting && ...` se gated hain, jabki toolbar Undo/Redo buttons Inspect OFF hone par bhi enabled rehte hain. Settings dialog keyboard list (`Ctrl / Cmd + Z — Undo annotation`) is constraint ko mention nahi karti.
- **Impact:** Keyboard users documented `Space` shortcut se Inspect exit nahi kar paate aur Inspect pause/off karke Undo shortcut press karne par kuch nahi hota.
- **Supporting Evidence:** Source inspection lines 282–314 + Chrome `SPACE KEY CHECK` (`before: "true", afterSynth: "true"`) + `TEST G` (`Ctrl+Z` with Inspect OFF kept `badge: "1"` unchanged).
- **Recommended Solution:** `handleInspectKey` mein `event.key === " "` par `setInspection(false)` add karein (aur window listener mein ya docs mein clear karein ki `Ctrl+Z` toolbar open hone par kaam karega jab input focused na ho).
- **Verification Criteria:** Inspect mode mein `Space` press karne par `isInspecting === false` ho jaye; expanded toolbar (Inspect OFF) mein `Ctrl+Z` latest annotation undo kare.

---

### BUG-07 [P1 — High]: Bridge Snapshot Sync (`syncBridgeSnapshot`) 2nd+ annotations ya partial deletion par stale rehta hai

- **Location:**
  - [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx#L317-L345)
  - [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx#L476-L498)
- **Root Cause:**
  1. `syncBridgeSnapshot(previous, next)` line 333 sirf `if (previous.length === 0 && next.length > 0)` par bridge ko snapshot bhejta hai. Agar page par 2 annotations hain (`#1` aur `#2`) aur user `#2` ko delete ya Undo karta hai (`previous.length === 2`, `next.length === 1`), toh bridge ke paas ab bhi deleted `#2` ka stale snapshot store rehta hai!
  2. Line 476–484 mein `selection.kind === "area"` annotations `onGroupSnapshot` chalati hain lekin `bridge` ko koi snapshot nahi bhejtien.
- **Impact:** Bridge consumer (`/api/snapshot`) ko undo/delete ke baad stale ya wrong element snapshot milta hai.
- **Supporting Evidence:** Direct code trace of `PageProbe.tsx` lines 317–345 & 644–651.
- **Recommended Solution:** Jab latest annotation change ho (chahe length `2 -> 1` ho ya `1 -> 2` on redo), tab `next` ki latest snapshot-bearing annotation bridge ko send karein.
- **Verification Criteria:** 2 annotations save karne ke baad 2nd delete/undo karne par `GET /api/snapshot` mein 1st annotation ka snapshot return ho.

---

### BUG-08 [P2 — Medium]: Closed `SettingsPanel` CSS override se `visibility: visible` aur `opacity: 1` rehta hai

- **Location:**
  - [packages/react/src/preferencesPanelStyles.ts](./packages/react/src/preferencesPanelStyles.ts#L12-L16)
  - [packages/react/src/settingsStyles.ts](./packages/react/src/settingsStyles.ts#L17-L43)
- **Root Cause:** `SettingsPanel.tsx` line 303 `settingsStyles + preferencesPanelStyles` concatenate karta hai. `preferencesPanelStyles.ts` lines 12–15 par `[data-pageprobe-ui].pp-settings-panel.pp-preferences-panel` higher specificity ke saath `opacity: 1; visibility: visible; translate: none; transition: none;` set karta hai, jo `data-open="false"` par `settingsStyles.ts` ki `opacity: 0; visibility: hidden;` rules ko override kar deta hai.
- **Impact:** Settings band karne par sirf inner `<motion.div className="pp-settings-surface">` opacity `0` hota hai, jabki outer `.pp-preferences-panel` wrapper `visibility: visible; opacity: 1` hi rehta hai (luckily `inert={!open}` aur `pointer-events: none` click/focus block karte hain, lekin style semantics aur reduced-motion close state broken hai).
- **Supporting Evidence:** Headless Chrome `Closed SettingsPanel CSS visibility check`: `dataOpen: "false"`, `panelVisibility: "visible"`, `panelOpacity: "1"`, `surfaceOpacity: "0"`.
- **Recommended Solution:** `preferencesPanelStyles.ts` mein `visibility: visible; opacity: 1` ko sirf `[data-open="true"]` par scope karein (ya default `.pp-settings-panel` rules inherit karne dein).
- **Verification Criteria:** Settings close hone par `getComputedStyle(panel).visibility === "hidden"`.

---

### BUG-09 [P2 — Medium]: Settings Integrations tab ke sabhi descriptive hints ellipsis (`...`) se truncate ho jaate hain

- **Location:**
  - [packages/react/src/preferencesPanelStyles.ts](./packages/react/src/preferencesPanelStyles.ts#L348-L355)
  - [packages/react/src/SettingsPanel.tsx](./packages/react/src/SettingsPanel.tsx#L551-L681)
- **Root Cause:** `.pp-setting-copy > small` par `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` laga hai jabki panel width sirf `292px` hai (`--pp-panel-width`).
- **Impact:** Critical hints — jaise custom template placeholders `{{route}}, {{count}}, {{annotations}}, {{exportedAt}}` aur JSON import validation notice — user ko adhe kate hue dikhte hain.
- **Supporting Evidence:** Headless Chrome measurements:
  - `"Choose Markdown prompt or structured JSON."`: `scrollW: 250` vs `clientW: 155` (**clipped**)
  - `"Placeholders: {{route}}, {{count}}, {{annotations}}, {{exportedAt}}"`: `scrollW: 337` vs `clientW: 248` (**clipped**)
  - `"Preferences persist locally per project."`: `scrollW: 203` vs `clientW: 131` (**clipped**)
  - `"Validated before applying; invalid JSON never overwrites current settings."`: `scrollW: 391` vs `clientW: 248` (**clipped**)
- **Recommended Solution:** `.pp-setting-copy > small` (especially `.pp-setting-stack` ke andar) par `white-space: normal; line-height: 1.35;` allow karein.
- **Verification Criteria:** Sabhi tabs ke `.pp-setting-copy > small` elements par `scrollWidth <= clientWidth` ho.

---

### BUG-10 [P2 — Medium]: `@pageprobe/cli` mein empty `PAGEPROBE_ALLOWED_ORIGINS=""`, missing `--port` / `EADDRINUSE` handling

- **Location:**
  - [packages/cli/src/index.ts](./packages/cli/src/index.ts#L257-L272)
  - [packages/cli/src/index.ts](./packages/cli/src/index.ts#L101-L109)
- **Root Cause:** `process.env.PAGEPROBE_ALLOWED_ORIGINS?.split(",")` empty string `""` ko `[""]` bana deta hai aur `new URL("")` startup par crash kar deta hai. Saath hi port hardcoded `DEFAULT_SERVER_PORT` (`4141`) hai without CLI `--port` flag ya `server.on("error")` handler (port occupied hone par raw uncaught `EADDRINUSE` stacktrace throw hota hai).
- **Impact:** CLI usability aur startup reliability dev workflows mein kamzor hoti hai.
- **Supporting Evidence:** Code inspection of `packages/cli/src/index.ts` lines 257–272.
- **Recommended Solution:** `.filter(Boolean)` lagayein, `--port` / `PAGEPROBE_PORT` support add karein, aur friendly `EADDRINUSE` error handler lagayein.
- **Verification Criteria:** `PAGEPROBE_ALLOWED_ORIGINS=""` aur port collision par clean message + non-zero exit code aaye bina unhandled crash ke.

---

### BUG-11 [P3 — Low]: Area drag selection non-groupable text elements (`h1`, `p`, `div`) par excessive strict hai

- **Location:**
  - [packages/core/src/inspectionSelection.ts](./packages/core/src/inspectionSelection.ts#L3-L30)
- **Root Cause:** `allowPartial` (50% area overlap) sirf `groupableSelector` (`button, a, input, [role], section, article, main...`) par enabled hai. Agar drag `<h1>` ya `<p>` ka 90% cover kare aur `<section>` ka <50% cover kare, toh dono skip ho jaate hain (`members.length === 0`) aur marquee release karne par kuch bhi open nahi hota.
- **Impact:** User ko confusion hota hai jab visible text heading ke upar drag karne par popover nahi khulta.
- **Supporting Evidence:** Chrome `DRAG TRACE` (`x1: 167, y1: 223` to `x2: 665, y2: 541` across `h1` + `.description`): `members: 0, popoverOpen: false`. Jab `.actions` buttons par drag kiya toh `members: ["button.primary-button", "button.secondary-button"]` (`popoverOpen: true`).
- **Recommended Solution:** Headings (`h1-h6`), `p`, `li`, ya image-less leaf blocks ke liye bhi threshold-based partial overlap allow karein (jab nested container already matched na ho).
- **Verification Criteria:** `h1` ke 75% area par drag karne par marquee `h1` ko select kare.

---

## 5. Code Quality Issues

1. **[P1] Huge Inline CSS String Literal Types in `.d.ts` Output:**
   - **Files:** [settingsStyles.ts](./packages/react/src/settingsStyles.ts#L1), [annotationStyles.ts](./packages/react/src/annotationStyles.ts#L1), [preferencesPanelStyles.ts](./packages/react/src/preferencesPanelStyles.ts#L2), [inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts#L1)
   - **Root Cause:** Template literal exports par `: string` type annotation nahi hai, isliye TypeScript declaration emit poori CSS string ko `.d.ts` mein literal type ke roop mein dump kar deta hai (`settingsStyles.d.ts` = `21.2 KiB`, `annotationStyles.d.ts` = `19.6 KiB`, total `.d.ts` = `95.77 KiB`!).
   - **Impact:** Slow IDE/TypeScript checks aur bloated package types.
   - **Recommended Solution:** `: string` annotation add karein (`export const settingsStyles: string = ...`) aur style files ko barrel/internal rakhein.
   - **Verification Criteria:** `packages/react/dist/*Styles.d.ts` files `~50 bytes` ki ho jayein.

2. **[P2] Unused Build Dependency (`tailwindcss` & `@tailwindcss/cli`):**
   - **File:** [packages/react/package.json](./packages/react/package.json#L40-L43), [packages/react/src/annotation.css](./packages/react/src/annotation.css)
   - **Root Cause:** `annotation.css` pure CSS custom properties (`:host, :where(...)`) file hai jisme koi `@import "tailwindcss"` ya utility directive nahi hai, phir bhi `@tailwindcss/cli` + `tailwindcss` (`^4.3.5`) heavy binary/CSS toolchain sirf 190 lines CSS minify karne ke liye devDependencies mein hai.
   - **Impact:** Heavy install size aur unnecessary native dependency surface.
   - **Recommended Solution:** `lightningcss` / `esbuild` CSS minify ya zero-dep Node script se `tokens.css` build karein aur Tailwind packages hata dein.
   - **Verification Criteria:** Generated `dist/annotation.css` aur `src/designTokens.d.ts` identical rahein bina `tailwindcss` ke.

3. **[P2] Zero ESLint / Formatter Enforcement:**
   - **File:** [package.json](./package.json), [turbo.json](./turbo.json)
   - **Root Cause:** `pnpm turbo lint` exits `0` with `0` tasks kyunki kisi bhi package mein `lint` script ya `eslint` config nahi hai.
   - **Impact:** Dead props, missing type annotations, aur formatting inconsistencies CI mein fail nahi hotin.
   - **Recommended Solution:** Root flat `eslint.config.mjs` (`typescript-eslint` + `react-hooks`) add karein.
   - **Verification Criteria:** `pnpm lint` real lint tasks run kare aur pass ho.

4. **[P3] Dead / Unused Props & Branding / Doc Drift:**
   - **Files:** [useToolbarAnchoredDialog.ts](./packages/react/src/useToolbarAnchoredDialog.ts#L9-L25), [SettingsPanel.tsx](./packages/react/src/SettingsPanel.tsx#L77-L78), `FEATURES.md` (since removed) vs [docs/FEATURES.md](./docs/FEATURES.md).
   - **Details:** `anchorRight` aur `anchorBottom` props `useToolbarAnchoredDialog` mein pass hote hain aur dependency array mein hain par function body mein use nahi hote (useless `place()`/`handleOpen` re-runs trigger kar sakte hain jab toolbar position props pass hon). Saath hi repo mein brand names mix hain (`Visor` in SettingsPanel/Export header vs `PageProbe` in package names, CLI, README, aria-labels), aur root `FEATURES.md` vs `docs/FEATURES.md` duplicate files hain.
   - **Recommended Solution:** Unused props remove karein, single canonical `docs/FEATURES.md` rakhein, aur branding unify karein.

---

## 6. State Management Assessment

### Current State Architecture

| State Domain | Mechanism Used | Source of Truth | Scope |
| :--- | :--- | :--- | :--- |
| **Annotations + Undo/Redo History** | Custom external store + `useSyncExternalStore` | `createAnnotationStore` ([annotations.ts](./packages/core/src/annotations.ts)) | Instance (`ActivePageProbe`) |
| **Live DOM Weak Tracking** | `WeakMap` + `WeakRef` Map (`LiveElementRegistry`) | `createLiveElementRegistry` ([annotations.ts](./packages/core/src/annotations.ts)) | Instance (coupled to DOM) |
| **Session Persistence** | `sessionStorage` + `localStorage` (`v1`) | `createAnnotationSessionPersistence` ([sessionPersistence.ts](./packages/core/src/sessionPersistence.ts)) | Project + Tab Session |
| **Animation Pause State** | External controller + `useSyncExternalStore` | `createAnimationPauseController` ([animationControl.ts](./packages/core/src/animationControl.ts)) | Page / Selection |
| **Preferences & Appearance** | React `useState` + `useLayoutEffect` + `localStorage` | `readStoredPreferences` ([probePreferences.ts](./packages/react/src/probePreferences.ts)) | Project-scoped |
| **Toolbar & Draft/Dialog UI State** | Local React `useState` / `useRef` | `ActivePageProbe` & `InspectToolbar` | UI ephemeral |

### Assessment & Synchronization Findings

- **Props Drilling / Component Coupling:** `InspectToolbar` (`34` props) aur `SettingsPanel` (`32` props) thode prop-heavy hain kyunki `ActivePageProbe` saara orchestration ek component (`735 lines`) mein rakhta hai.
- **Unnecessary Re-renders / Listeners:**
  - `PageProbe.tsx` line 293: `const select = useCallback(..., [annotations, liveElements]);` har annotation save par `useInspectionSelection` ka `useEffect` re-run karta hai aur **13 global `window` listeners tear down + re-attach** karta hai (`inspectionSelection.ts:207`).
  - `PageProbe.tsx` line 545: `resolutionById` dependency array mein unused `isInspecting` hai (`eslint react-hooks/exhaustive-deps` warning candidate).
  - `PageProbe.tsx` line 131–135: `persistenceRef` aur `storeRef` mount ke baad `projectKey`/`persistence` prop changes ko ignore karte hain.
- **State Bugs Found:** StrictMode double-dispose on `animationControllerRef` (`BUG-01`) aur stale `syncBridgeSnapshot` (`BUG-07`).

### Verdict: Kya Zustand ya koi aur State Library chahiye?

**NAHI — Zustand ya Redux jaisi external state library ki abhi koi genuine zaroorat NAHI hai.**

**Evidence-backed Reasons:**
1. Visor ka core architecture intentionally framework-independent banaya ja raha hai ([docs/ROADMAP.md](./docs/ROADMAP.md#L9)), jiske liye framework-agnostic `@pageprobe/core` stores (`subscribe` + `getState` + `useSyncExternalStore`) already ideal aur zero-dependency hain.
2. Bundle mein pehle se hi `motion` (`136.7 KB`) bhaari hai; Zustand add karne se dependency footprint badhega jabki asal bugs (`StrictMode` ref disposal, `select` callback stability, aur `syncBridgeSnapshot`) **framework-independent store pattern ke bug nahi balki React lifecycle/hook wiring bugs hain**.
3. Prop drilling kam karne ke liye `ActivePageProbe` se ek lightweight React Context (`PageProbeContext`) ya `useRef` stable callback ref use karna kaafi hai — **0 extra dependencies**.

---

## 7. Performance Measurements & Optimization Opportunities

### 7.1 Measured Package & Bundle Sizes

| Artifact / Scenario | Raw Size | Gzip Size | Notes |
| :--- | :--- | :--- | :--- |
| `examples/react-vite` **Production Build** (`enabled` false / lazy DEV) | `218.31 KiB` JS (`+ 3.45 KiB` CSS) | `68.04 KiB` JS | `0 bytes` Visor code included (`grep` confirmed `NONE_FOUND`) |
| Clean React 19 Baseline (`createRoot` only) | `216.06 KiB` JS | `67.15 KiB` JS | Baseline without Visor |
| **Active `<PageProbe enabled />` Consumer Build** | **`609.43 KiB` JS** (`+ 4.29 KiB` CSS) | **`182.69 KiB` JS** | **Visor Net Cost: `+393.37 KiB` raw / `+115.54 KiB` gzip** |

**Exact Minified Dependency Breakdown (`esbuild --metafile` on active bundle `625,819 B`):**

| Bucket | Minified Bytes | % of Visor Cost (`403,771 B`) | Optimization Opportunity |
| :--- | :--- | :--- | :--- |
| `@pageprobe/react` (UI + inline CSS strings) | `172,406 B` (`168.37 KiB`) | **42.7%** | Deduplicate shared CSS injected inside multiple `<ShadowOverlay>` instances |
| `motion` (`motion` + `motion-dom` + `motion-utils`) | `136,711 B` (`133.51 KiB`) | **33.9%** | **Biggest win:** CSS transitions + `animate()`/WAAPI ya `<LazyMotion>` se ~100–130 KB bach sakta hai |
| `@pageprobe/core` | `52,870 B` (`51.63 KiB`) | **13.1%** | Reasonable for full DOM geometry, hierarchy, export, persistence, & bridge |
| `@hugeicons/*` | `26,654 B` (`26.03 KiB`) | **6.6%** | Reasonable (tree-shaken icons) |
| Other (`tslib` / interop) | `13,024 B` (`12.72 KiB`) | **3.2%** | Standard |

### 7.2 Real Chrome Runtime & 2,500-Node Stress Benchmarks

Headless Google Chrome `158.0` (`1280×800`) par measured:
- **DOM Stress Test (`2,500` injected interactive `<button>` nodes + `50` rapid `mousemove` events):** **`13.00 ms`** (`0.26 ms/hover`, batched via `requestAnimationFrame` in `HoverInspector`).
- **Scroll Geometry Stress (`20` rapid scroll dispatches):** **`0.10 ms`** (idle polling zero hai; `GeometryScheduler` event-driven rAF coalescing cleanly kaam karti hai).
- **JS Heap Usage:** `23.03 MB` (before stress) -> `23.25 MB` (after stress + cleanup) — stable memory footprint.

### 7.3 Optimization Opportunities

1. **[P2] Repeated `<style>` String Injection in Shadow Hosts & SSR (`29.3 KiB`):** Har `<ShadowOverlay>` apna poora `<style>` text clone karta hai (e.g., `SettingsPanel` + `ClearDialog` + `AnnotationPanel` alag-alag hosts mein `settingsStyles` `~20.6 KB` inject karte hain). Modern `CSSStyleSheet` (`adoptedStyleSheets`) share karne se multi-dialog memory aur DOM size kaafi kam ho sakta hai.
2. **[P2] `motion` Runtime Bundle Overhead (`136.7 KiB`):** Toolbar transition aur panel fades pure CSS transitions / `Element.animate()` se easily handle ho sakte hain, jisse dev-mode bundle 34% halka hoga.
3. **[P2] `useToolbarPosition` Animation Frame Re-clamping:** Toolbar spring animation ke dauran `ResizeObserver` har frame par `reclamp()` + `setState` chala sakta hai; expand/collapse animation complete hone par ya anchored edge use karke unnecessary layout thrashing roki ja sakti hai.

---

## 8. UI/UX Issues

1. **[P1] Top-Left / Bottom-Left Corner Collapse Drift (`BUG-03`):** Launcher collapse par `left: 20px` se `left: 520px` par jump kar jaata hai.
2. **[P1] Host CSS `!important` Leakage into Toolbar (`BUG-04`):** Non-ShadowDOM `InspectToolbar` mein host CSS `button { font-size: 28px !important; letter-spacing: 5px !important; }` directly apply ho jaati hai.
3. **[P2] Mobile (`375px` / `414px`) Toolbar Right-Edge & Controls Clipping:**
   - **Location:** [inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts#L28), [inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts#L278-L283)
   - **Evidence:** Chrome mobile emulation mein `viewportW: 414`, `tbLeft: 16`, `tbRight: 414` (right gutter `0px`, edge-to-edge touch), aur `toolsRow` width `497px` vs visible `tools` clientWidth `346px` (**`clippedControls: true`** — Copy Prompt aur right tools cut ho jaate hain aur horizontal scroll ki koi visual cue/affordance nahi hai; also `@media (max-width: 600px)` ke just upar `601px–620px` par `overflow-x: auto` OFF rehta hai jabki expanded toolbar width `549px` + margins `~565px` hai!).
   - **Recommended Solution:** Always enable subtle horizontal scroll (`overflow-x: auto; scrollbar-width: none;`) on `.pp-tools` regardless of `600px` breakpoint + symmetrical `8px` clamp + scroll fade cue.
4. **[P2] Settings Integrations Hint Clipping (`BUG-09`):** `white-space: nowrap` ke kaaran placeholders `{{route}}, {{count}}...` aur validation messages cut ho jaate hain.
5. **[P2] Dark Theme Panel Shadow Removed:**
   - **Location:** [preferencesPanelStyles.ts](./packages/react/src/preferencesPanelStyles.ts#L32), [annotationStyles.ts](./packages/react/src/annotationStyles.ts#L97), [inspectToolbarStyles.ts](./packages/react/src/inspectToolbarStyles.ts#L35)
   - **Evidence:** `box-shadow: none` explicitly set hone se dark host UI ke upar Settings/Toolbar panels sirf 1px border par depend karte hain aur depth separation kam lagti hai.
6. **[P2] Closed `SettingsPanel` CSS Override (`BUG-08`):** `visibility: visible` remains on closed `.pp-preferences-panel`.
7. **[P3] Reduced Motion & Top-Layer Caveats:** `useReducedMotion` transitions properly zero-out karta hai (code verified in `SettingsPanel`, `AnnotationPopover`, `InspectionOutline`, `useToolbarTransition`), lekin native `<dialog>.showModal()` ya `popover` top-layer elements ke upar `z-index: 2147483647` stack nahi ho sakta (documented in README/docs).

---

## 9. Security Vulnerabilities & Production Readiness

### Security Strengths Verified
- Local bridge strictly `127.0.0.1` par bind hota hai, `Host` header validation karta hai (DNS rebinding mitigation), timing-safe `sha256` token comparison (`timingSafeEqual`), per-session rate limiting (`30 pair/min`, `120 req/min`), strict CORS origin allowlist, `MAX_BRIDGE_BODY_BYTES = 32 KiB`, aur token/session TTL expiry implement karta hai ([packages/cli/src/index.ts](./packages/cli/src/index.ts#L111-L255)).
- Chrome test mein confirmed: unauthenticated `GET /api/snapshot` returned `401`; console error URLs aur failed `fetch` URLs se `username:password`, `?query`, aur `#hash` cleanly strip hue (`https://user:pass@example.com/path?secret=123#top` -> `https://example.com/path`); Markdown export ne secret token text redact kiya; Settings JSON import ne `__proto__` pollution cleanly reject kiya (`protoPolluted: false`).
- `pnpm audit` (`192` prod + `91` dev packages) = **0 vulnerabilities**.

### Remaining Security & Production Readiness Gaps

1. **[P1] Bridge Origin-Bound Session Token Blocks Non-Browser CLI / MCP Readers:**
   - **Location:** [packages/cli/src/index.ts](./packages/cli/src/index.ts#L207-L209)
   - **Root Cause:** `session.origin !== origin` check `/api/snapshot` aur `/api/diagnostics` ke `GET` requests par bhi enforce hota hai. Browser ne `Origin: http://127.0.0.1:5173` ke saath pair kiya hota hai, jabki local coding agent / MCP stdio process bina `Origin` header ke request bhejta hai (`origin === undefined`).
   - **Impact:** Real Chrome test mein non-browser read request with valid `sessionToken` ko **`401 Invalid or expired session`** mila — yaani external AI agent bridge data padh hi nahi sakta jab tak browser `Origin` spoof na kare ya dedicated local read/MCP credential architecture na bane.
   - **Recommended Solution:** Browser write/session token aur local agent read/MCP access ko cleanly separate karein (e.g., loopback local reader token printed by CLI without browser `Origin` spoofing).
   - **Verification Criteria:** CLI/MCP reader authentic read token se `/api/snapshot` `200 OK` padh sake jabki mismatched browser `Origin` `403/401` par blocked rahe.

2. **[P1] Packaging Tarball Leaks (`.turbo/*.log`, `src/`, `test/`, stale `dist/`) (`BUG-02`):** Production release se pehle `"files"` whitelist aur clean build mandatory hai.

3. **[P2] SSR Execution Outputs 29.3 KiB Dev Inspector Styles + Markup (`enabled={true}`):**
   - **Location:** [packages/react/src/PageProbe.tsx](./packages/react/src/PageProbe.tsx#L89-L115)
   - **Root Cause:** `ActivePageProbe` SSR par `window === "undefined"` hone par bhi `<style>` + `<InspectToolbar>` HTML render karta hai (measured `29,259 bytes`), jabki client `useLayoutEffect` preferences load karke theme/position badalta hai.
   - **Impact:** SSR HTML bloat, server `useLayoutEffect` warnings, aur saved dark-mode theme par client hydration mismatch risk.
   - **Recommended Solution:** `ActivePageProbe` ko client mount (`useEffect` state `hasMounted`) ke baad hi UI render karne dein, taaki SSR hamesha clean `null` / `{children}` return kare.
   - **Verification Criteria:** `renderToString(<PageProbe enabled />)` output `""` (empty) ho aur Next.js SSR mein zero hydration warnings aayein.

4. **[P3] `window.fetch` Interceptor Coexistence Risk:**
   - **Location:** [packages/core/src/diagnostics.ts](./packages/core/src/diagnostics.ts#L126-L130)
   - **Root Cause:** Agar koi host library ya analytics SDK `PageProbe` ke baad `window.fetch` ko wrap aur baad mein restore karti hai, toh `PageProbe` wrapper silently overwrite ho sakta hai (`uninstall` mein `if (window.fetch === wrapped)` check safe hai, lekin overwrite detect/warning nahi hai).

---

## 10. Missing or Incomplete Features

Repository ke docs ([docs/ROADMAP.md](./docs/ROADMAP.md)), UI placeholders, aur standard production checklists ke against missing capabilities:

1. **MCP Stdio Server & Agent Integration (Roadmap `Planned P1`):** Local CLI mein MCP tools abhi implemented nahi hain; coding agents ko structured feedback/diagnostics read karne ka documented MCP path nahi hai.
2. **Screenshot Context Capture (`V21` Placeholder):** [AnnotationPopover.tsx](./packages/react/src/AnnotationPopover.tsx#L382-L396) mein `"Attach screenshot"` button (`"Not available yet"`) disabled placeholder hai.
3. **Toolbar `Preview` Action Placeholder:** [InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx#L376) par `<ToolbarButton label="Preview" disabled />` permanently disabled placeholder hai.
4. **Framework-Independent Core Inspector & Non-React Adapters (Roadmap `Planned P1`):** UI orchestration aur toolbar abhi `@pageprobe/react` mein tightly coupled hain; plain HTML/Vue/Svelte/Angular adapters nahi hain.
5. **Automated Multi-Browser E2E & Release CI (`Roadmap Planned P2`):** Playwright suite, cross-browser verification (Firefox, Safari/WebKit), React 18 compatibility matrix, aur ESLint config absent hain.
6. **Marketing/Docs Site (`apps/web`):** Sirf placeholder `README.md` hai.

---

## 11. Recommended Technology Changes (Only Genuinely Necessary)

| Change | Priority | Evidence & Justification | What NOT to Change |
| :--- | :--- | :--- | :--- |
| **Remove `tailwindcss` & `@tailwindcss/cli` from `@pageprobe/react`** | **P2** | `annotation.css` pure CSS variables hai (0 Tailwind directives); `esbuild` ya `lightningcss` se same `4.29 KiB` CSS bina heavyweight CLI dependency ke ban sakti hai. | `tokens.css` CSS custom-property design system achha hai — keep it! |
| **Replace / Slim Down `motion` (`136.7 KiB`)** | **P2** | Measured `esbuild` bundle mein `motion` akela `136,711 B` (`33.9%` of Visor JS) leta hai sirf 4–5 simple spring/opacity transitions ke liye. CSS Transitions + native `Element.animate()` (WAAPI) se ~120 KB save ho sakta hai. | **Do NOT add Zustand / Redux** — custom `useSyncExternalStore` core store framework-agnostic architecture ke liye better hai. |
| **Add Root ESLint (`typescript-eslint` + `react-hooks`) & Playwright** | **P1/P2** | `pnpm lint` currently 0 tasks chalata hai aur browser bugs (StrictMode `dispose`, corner collapse drift) sirf real browser run mein dikhe. | Existing Node built-in `node:test` runner unit tests ke liye fast aur clean hai — keep it! |

---

## 12. Priority-wise Improvement Roadmap

| Priority | Item | Root Cause / Action | Effort |
| :--- | :--- | :--- | :--- |
| **P0** | Fix `<StrictMode>` `AnimationPauseController` & `LiveElementRegistry` lifecycle | [PageProbe.tsx](./packages/react/src/PageProbe.tsx#L148-L163) & [animationControl.ts](./packages/core/src/animationControl.ts) ko StrictMode-safe remountable banayein | Low |
| **P0** | Sanitize npm Packaging (`"files"`, clean `dist/`, remove orphan files) | Charon `packages/*/package.json` mein `"files": ["dist", "LICENSE"]`, clean `dist/` before `tsc`, review `"private"` before publish | Low |
| **P1** | Fix Left-Corner Toolbar Collapse Position Jump | [InspectToolbar.tsx](./packages/react/src/InspectToolbar.tsx#L322) & [useToolbarPosition.ts](./packages/react/src/useToolbarPosition.ts) mein corner-aware horizontal anchor (`left` vs `right`) | Medium |
| **P1** | Wrap `InspectToolbar` in `<ShadowOverlay>` | Host CSS `!important` leakage (`28px` font-size) completely eliminate karein | Medium |
| **P1** | Fix `LiveElementRegistry` `refKey` Seed & `syncBridgeSnapshot` | Existing `el-N` IDs seed karein aur delete/undo par bridge ko remaining latest snapshot sync karein | Low |
| **P1** | Fix Keyboard `Space` Exit & `Ctrl+Z` Scope + Local Reader Auth for Bridge/MCP | `handleInspectKey` mein `" "` support aur bridge CLI local read credential design | Medium |
| **P2** | Add `: string` Types to Style Exports + Client-Only SSR Gate + Fix Settings CSS/Truncation + Mobile Toolbar Scroll | `.d.ts` `40+ KiB` bloat khatam karein, SSR `29.3 KiB` output gate karein, `preferencesPanelStyles.ts` fix karein | Low–Med |
| **P2** | Tooling & Bundle Cleanup (`tailwindcss` removal, ESLint, Playwright CI, `motion` evaluation) | Real browser regression suite & leaner package bundle | Medium |
| **P3** | UX Polish (Area selection text overlap, disabled `Preview`/Screenshot messaging, doc/brand unification, CLI `--port`) | Complete feature polish | Low–Med |

---

## 13. Production Readiness Verdict

**Verdict: NOT READY FOR PRODUCTION RELEASE / PUBLIC NPM PUBLISH (Conditional Dev-Only Use Only)**

**Why:**
1. Core automated unit tests (`98/98`), security redaction, Shadow DOM overlays, aur zero-byte production exclusion (`vite build` + lazy import) solid hain.
2. Lekin **2 Critical (P0)** aur **5 High (P1)** gaps — specifically `<StrictMode>` mein Animation Pause feature ka poori tarah kaam na karna (jo `examples/react-vite` khud expose karta hai), npm tarballs mein `.turbo` logs / `test/` / orphan `dist/` files ka leak hona, Top-Left toolbar collapse jump, non-ShadowDOM toolbar CSS leakage, aur `refKey` / bridge sync bugs — public release ko block karte hain.

**Release Gate Checklist (Approval ke baad implement karne ke liye):**
- [ ] All **P0** items resolved & verified in real headless Chrome under React `<StrictMode>`.
- [ ] Clean `pnpm build && pnpm pack` tarball inspection passes with zero `.turbo/`, `src/`, `test/`, or orphan files.
- [ ] All **P1** UI, keyboard, SSR, and state sync bugs resolved & verified via browser E2E tests.
- [ ] `pnpm typecheck`, `pnpm test`, `pnpm lint`, aur real browser E2E suite cleanly pass ho.

---
*Waiting for user approval before implementing any fixes.*
