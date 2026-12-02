# Architecture

## Current system

```text
React host or marketing site
  └─ AnnotectInspector inspector and annotation UI
       ├─ DOM hit testing, geometry, and browser overlays
       ├─ In-memory annotation state for this mount
       └─ Optional paired HTTP client
            └─ Node.js loopback bridge
                 └─ Bounded, in-memory snapshot and diagnostics store per session
```

| Workspace | Responsibility and technology |
| --- | --- |
| [`packages/core`](../packages/core) | `@annotect/core`. Browser geometry, area selection, element snapshots, diagnostics, and the bridge client. Depends on the protocol and has no React dependency. |
| [`packages/react`](../packages/react) | `@annotect/react`. React lifecycle integration, inspection gestures, and overlay UI. Re-exports the existing browser helpers from core. |
| [`packages/cli`](../packages/cli) | `@annotect/cli`. The `annotect` command and Node HTTP bridge. Owns pairing, CORS, validation, and session storage. |
| [`packages/annotect`](../packages/annotect) | Public `annotect` package and command dispatcher. |
| [`packages/annotect-mcp`](../packages/annotect-mcp) | Stdio MCP implementation backed by the existing CLI bridge and its read-only snapshot API. |
| [`packages/protocol`](../packages/protocol) | `@annotect/protocol`. Wire types and constants shared by the core and CLI. |
| [`apps/web`](../apps/web) | Next.js App Router workspace for the marketing site. |

The facade depends on the React adapter. The adapter depends on core and protocol. Core and the CLI both depend on protocol. The MCP command depends on the CLI and protocol. pnpm links the workspaces. Turborepo builds dependencies before development and type checking. Only `packages/annotect` is published. Its build assembles compiled modules and declarations from the five private workspaces into package-local paths. The browser entry reaches the React adapter, core, and shared protocol. The executable and Node-only `annotect/bridge` export reach the server modules. Next.js builds the marketing site, which also serves the live demo.

## Browser and bridge data flow

The toolbar activates inspection. The inspector hit-tests the page and uses DOM rectangles, computed styles, animation-frame scheduling, and resize observation to place outlines, labels, and markers. Selection opens a React portal comment editor. Passive overlays allow pointer events through, while Inspect mode captures selection clicks to keep the corresponding site action from running.

Adding a new comment can generate an element snapshot. Comment text remains in client state. With a paired bridge, the browser sends that snapshot as JSON, along with any separately enabled diagnostics. The bridge authenticates the session, validates writes, and exposes session-scoped reads. See [API and limits](API.md).

The client compiles [annotation.css](../packages/react/src/annotation.css), the shared design-token source, during its build. `AnnotectInspector` gates inspector mounting until client hydration completes so SSR emits no inspector markup, and embeds the compiled tokens directly inside open Shadow DOM hosts for the toolbar, hover/annotation overlays, dialogs, and popovers without injecting light-DOM token stylesheets. Only the optional Inspect crosshair rule is applied at document scope while inspecting. Top-layer host elements (`<dialog>.showModal()`, open `[popover]`, fullscreen subtrees) render above Annotect's fixed `z-index` overlay and toolbar hosts (`2147483646`/`2147483647`). Snapshots use curated DOM data and computed styles.

## Design decisions from the feasibility review

- Start with an in-app overlay so developers can inspect their existing browser session without a separate managed browser or extension.
- Keep captures small and structured. Prefer a curated element snapshot over complete DOM trees or large automatic captures.
- Keep the local bridge small. Built-in Node HTTP and bounded memory cover the current route count and development workflow.
- Treat source-file mapping, screenshots, and framework-specific component metadata as separate capabilities that need independent validation. Cross-origin frames and closed shadow roots constrain DOM inspection.

The original design proposed React Fiber inspection, screenshots, and MCP as possible extensions. The [roadmap](ROADMAP.md) tracks the current priorities and deployment assumptions.
