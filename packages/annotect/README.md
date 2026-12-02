# Annotect

**Visual UI feedback for AI coding agents.**

[![npm version](https://img.shields.io/npm/v/annotect)](https://www.npmjs.com/package/annotect)
[![npm downloads](https://img.shields.io/npm/dm/annotect)](https://www.npmjs.com/package/annotect)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/codezenashish/annotect/blob/main/LICENSE)

Annotect is an in-app inspection and annotation toolkit for React. Point to the exact button, layout region, or group of elements you want changed, add a note, and share it with your coding agent alongside the DOM and style context needed to find it.

## Features

- **Visual inspection** — Pick elements on the rendered page and inspect their selectors, dimensions, DOM hierarchy, and computed styles.
- **Element and area annotations** — Click one element or drag across a group. Numbered markers let you reopen, edit, hide, or remove feedback.
- **Animation controls** — Pause and resume supported browser-managed animations across the page or for the current selection. Playing videos can also be paused when enabled.
- **Feedback export** — Copy or download Markdown or JSON. Markdown can include detailed style context or use a custom template.
- **MCP integration** — Give an MCP client read-only access to the latest redacted element snapshot from a paired browser session.

## Installation

Use React and React DOM 18 or 19. The CLI and MCP server require Node.js 22.12 or newer on a supported release line. Choose the command for your package manager.

```sh
npm install -D annotect
pnpm add -D annotect
yarn add --dev annotect
bun add -d annotect
```

## Quick Start

Mount `<Annotect />` once alongside your app. Start the development server and open the launcher in the bottom-right corner.

```tsx
import { Annotect } from "annotect";

export default function App() {
  return (
    <>
      <main>
        <h1>Account settings</h1>
        <button type="button">Save changes</button>
      </main>
      <Annotect />
    </>
  );
}
```

## Framework Integration

### React

Use the Quick Start component in your client tree. Your build tool must set `process.env.NODE_ENV` to `development` to activate the default inspector.

### Vite

The Quick Start works with a static import. To keep inspector code out of production bundles, put the import in a separate module and load it only when `import.meta.env.DEV` is true.

```tsx
// AnnotectOverlay.tsx
export { Annotect as default } from "annotect";
```

```tsx
// App.tsx
import { lazy, Suspense } from "react";

const AnnotectOverlay = import.meta.env.DEV
  ? lazy(() => import("./AnnotectOverlay"))
  : null;

export default function App() {
  return (
    <>
      <main><h1>Account settings</h1></main>
      {AnnotectOverlay && (
        <Suspense fallback={null}>
          <AnnotectOverlay />
        </Suspense>
      )}
    </>
  );
}
```

### Next.js App Router

Render Annotect inside the root layout. Annotect is a client component, so the layout can remain a server component.

```tsx
// app/layout.tsx
import type { ReactNode } from "react";
import { Annotect } from "annotect";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Annotect />
      </body>
    </html>
  );
}
```

## How It Works

1. **Inspect** — Open the launcher and point at an element to see its layout and style context.
2. **Annotate** — Click an element or drag across an area, write the desired change, and save the note.
3. **Export** — Use **Copy Prompt** or download Markdown or JSON from **Settings → Integrations**.
4. **Share with an AI agent** — Paste the feedback into your coding agent so the request travels with its selectors and element context.

## MCP Integration

Configure a stdio MCP client to launch the installed command from your app directory.

```json
{
  "mcpServers": {
    "annotect": {
      "command": "npx",
      "args": ["annotect", "mcp"]
    }
  }
}
```

Use the equivalent command and arguments if your client uses a different configuration format.

1. Start the MCP server in your client and find the pairing token in the server’s stderr logs.
2. Open **Settings → Integrations** in the Annotect toolbar, enter the token, and select **Connect agent**.
3. Save an annotation and ask the agent to call `get_latest_snapshot`.

The tool returns the latest redacted element snapshot from the paired browser session. Annotation comments and history stay in the browser. Share them through **Copy Prompt** or a file export. Keep pairing tokens out of source control and shared logs.

## CLI Commands

Run these commands from a project where Annotect is installed.

| Command | Behavior |
| --- | --- |
| `npx annotect mcp` | Start the stdio MCP server and its loopback bridge on port `4747`. The default allowed browser origins use `localhost` or `127.0.0.1` on ports `3000` and `5173`. |
| `npx annotect bridge` | Start the standalone local HTTP bridge on port `4141`. Its default allowed browser origins use `localhost` or `127.0.0.1` on port `5173`. |
| `npx annotect --help` | Print command usage. |

Both commands accept `--port` and the `ANNOTECT_PORT` environment variable. The command-line option takes precedence. Set `ANNOTECT_ALLOWED_ORIGINS` to a comma-separated list of exact development origins when needed.

To pair the default React component with the standalone bridge, match its endpoint explicitly.

```tsx
<Annotect endpoint="http://127.0.0.1:4141" />
```

## Configuration

All `AnnotectProps` are optional.

| Prop | Behavior |
| --- | --- |
| `children` | React content rendered alongside the inspector, including when the overlay is inactive. |
| `endpoint` | Built-in pairing endpoint. Defaults to `http://127.0.0.1:4747`. Use a loopback HTTP origin with an optional port. |
| `bridge` | An `AnnotectBridge` created with `createAnnotectBridge`. Takes precedence over `endpoint`. |
| `diagnostics` | Independently enable `consoleErrors` or `fetchFailures` for a paired bridge. Both are off by default. |
| `projectKey` | Scope Settings and toolbar position. Falls back to `persistence.projectId` or the host origin and path. |
| `persistence` | Persist sanitized annotation sessions locally. Defaults to enabled where storage is available. Set `false` for in-memory annotations. |
| `componentAdapter` | Supply component names and hierarchy through a `ComponentHierarchyAdapter`. Optional source metadata is included when provided by the adapter. |
| `onSnapshot` | Receives an element snapshot for a new individual annotation. With a bridge, the callback runs after a successful write. |
| `onGroupSnapshot` | Receives the captured element snapshots for a new area annotation. |
| `onError` | Receives inspector and integration errors. |
| `demo` | Explicitly enable the browser-only inspector in production for a public demo. Pairing and bridge delivery are skipped in this mode. |

The `persistence` object supports `enabled`, `projectId`, `sessionId`, `ttlMs`, `maxAnnotations`, `maxBytes`, `maxSessions`, `storage`, and `sessionStorage`.

For explicit activation, import `AnnotectInspector` and pass `enabled` in a client entry. The package embeds the inspector styles and also exports the optional stylesheet at `annotect/tokens.css`. Node.js integrations can import the standalone bridge API from `annotect/bridge`.

## Development and Production Behavior

By default, `<Annotect />` activates only when `process.env.NODE_ENV === "development"`. The overlay mounts on the client after hydration, and production builds render any supplied children without the overlay. Keep dev dependencies installed while building if you use a static import. Use a development-gated import if you also need to exclude the code from production bundles.

## Browser Compatibility

The browser regression suite runs against Chromium, Firefox, and WebKit, and the inspector has been verified in those engines. Clipboard permissions vary by browser and context. Annotect provides manual copy and download when clipboard writes are blocked.

## Documentation

<!-- - [Marketing site and live demo source](https://github.com/codezenashish/annotect/tree/main/apps/web) -->
- [Documentation and API reference](https://github.com/codezenashish/annotect/blob/main/docs/API.md)
- [GitHub repository](https://github.com/codezenashish/annotect)
- [Report an issue](https://github.com/codezenashish/annotect/issues)
- [Changelog](https://github.com/codezenashish/annotect/blob/main/CHANGELOG.md)

## Contributing

Bug reports and pull requests are welcome. Follow the local setup and verification instructions in the [contributing guide](https://github.com/codezenashish/annotect/blob/main/CONTRIBUTING.md).

## License

[MIT](https://github.com/codezenashish/annotect/blob/main/LICENSE)
