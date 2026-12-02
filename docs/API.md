# API reference

## React integration

The `annotect` package exports `Annotect` and `AnnotectProps`. It embeds the inspector styles and also exposes the optional `annotect/tokens.css` stylesheet. Mount `<Annotect />` once in a React client tree. It enables the inspector only when the bundler sets `process.env.NODE_ENV` to `development`. `endpoint` defaults to `http://127.0.0.1:4747` and accepts a loopback HTTP origin with host `localhost` or `127.0.0.1`, an optional port, and no credentials, path, query, or fragment. Use **Settings → Integrations** to pair with the runtime token. A supplied `bridge` takes precedence over `endpoint`.


The marketing site explicitly passes `demo` to mount the browser-only inspector in production. This mode skips bridge pairing and delivery. For regular apps, `<Annotect />` remains development-only.

Import `AnnotectInspector` from `annotect` in a development-only client entry. Use your host's development flag to keep that entry out of production bundles. In Vite, guard the conditional import with `import.meta.env.DEV`.

The current browser adapter supports React 18 and 19 through `react` and `react-dom` peer dependencies; the marketing site and browser tests use React 19. Install compatible React packages in the host application alongside `annotect`. Keep the inspector in a client-only/development entry in SSR frameworks. `AnnotectInspector` emits no inspector markup during server rendering and mounts after client hydration; `enabled={false}` renders only `children`. See the [installation instructions](../README.md#install-in-a-react-app).

| Prop | Meaning |
| --- | --- |
| `enabled` | Enables the overlay. Defaults to `false`. |
| `projectKey` | Optional project scope key used to isolate locally persisted Settings preferences and toolbar position. Falls back to `persistence.projectId` or the current origin/path. |
| `children` | Optional React content rendered alongside the overlay. |
| `bridge` | Optional `AnnotectBridge` for snapshot and diagnostic delivery. |
| `diagnostics` | Optional `consoleErrors` and `fetchFailures` booleans. Each defaults to off and requires a bridge. |
| `persistence` | Optional `boolean` or `AnnotectPersistenceOptions` (`enabled`, `projectId`, `sessionId`, `ttlMs`, `maxAnnotations`, `maxBytes`, `maxSessions`, `storage`, `sessionStorage`). Defaults to `true` in browser environments. |
| `componentAdapter` | Optional `ComponentHierarchyAdapter` providing reliable framework component names/ancestors for DOM elements when available. Exports include the adapter’s component name and optional workspace-relative `sourceFile` and one-based `sourceLine` for the selected element. Missing fields are omitted. |
| `onSnapshot` | Receives an element snapshot on a new annotation. With a bridge, it runs after the write succeeds. |
| `onGroupSnapshot` | Receives an array of redacted element snapshots when a new area annotation is added. The group remains in browser state and uses this callback for integration. |
| `onError` | Receives errors from the inspector, diagnostic setup or teardown, snapshot delivery, storage persistence, and snapshot callbacks. Toggle `enabled` off and back on to remount the inspector after a fatal error. |

A minimal local inspection component can render `<AnnotectInspector enabled />`. To send data to the bridge, collect the pairing token at runtime and create one bridge per intended browser session.

```tsx
import { createAnnotectBridge, AnnotectInspector } from "annotect";

const bridge = createAnnotectBridge({ pairingToken });
await bridge.connect();

// Render within your development-only client entry.
const inspector = <AnnotectInspector enabled bridge={bridge} />;
```

### Client helpers

| Export | Behavior |
| --- | --- |
| `createAnnotectBridge({ pairingToken, port?, endpoint? })` | Creates a loopback client. The port defaults to `4141`, and an explicit loopback HTTP endpoint overrides it. Use `connect()` to pair explicitly, or let the first write pair lazily. |
| `createElementSnapshot(element)` | Captures a redacted `ElementSnapshot` from the DOM. |
| `sendElementSnapshot(snapshot, bridge)` | Sends an existing snapshot through the supplied bridge. |
| `inspectAndSendElement(element, bridge)` | Captures, sends, and returns a snapshot. |
| `installConsoleErrorInterceptor(bridge)` | Subscribes to `console.error` and returns a cleanup function. |
| `installFetchFailureInterceptor(bridge)` | Subscribes to failed `fetch` requests and returns a cleanup function. |

`AnnotectInspectorProps`, `AnnotectPersistenceOptions`, `AnnotectBridge`, `ComponentHierarchyAdapter`, `ComponentHierarchyAdapterResult`, and `ElementSnapshot` are exported types.

The toolbar stores its viewport position as two offsets under `annotect.toolbar.position` (or `annotect.toolbar.position.<scope>` when scoped by `projectKey`) in the host origin’s local storage, and validated settings preferences are persisted per project under `annotect.settings.v1.<scope>`. When `persistence` is enabled, sanitized annotation sessions are persisted in bounded `localStorage` entries (`annotect.annotations.v1:<projectId>:<sessionId>`) keyed by per-project tab session IDs stored under `annotect.session.v1:<projectId>` in `sessionStorage` (excluding raw DOM nodes, sensitive fields, tokens, and URL credentials). Bridge credentials stay in memory.

## Bridge configuration

Start the standalone bridge with `npx annotect bridge` in an app with Annotect installed. Node.js consumers can import the bridge API from `annotect/bridge`. The CLI listens on `http://127.0.0.1:4141` by default. Set `ANNOTECT_PORT` or pass `--port <1–65535>` to choose another port; the CLI argument takes precedence. Its browser origin allowlist defaults to `http://localhost:5173` and `http://127.0.0.1:5173`. Set `ANNOTECT_ALLOWED_ORIGINS` to a comma-separated list of exact HTTP(S) origins. An unset or blank value keeps the defaults; invalid nonblank origins fail startup.

```sh
ANNOTECT_ALLOWED_ORIGINS=http://localhost:3000 ANNOTECT_PORT=4242 npx annotect bridge
# Or override ANNOTECT_PORT for one run:
npx annotect bridge --port 4243
```

The CLI prints two independent credentials on startup:

- **Pairing token** (valid for 15 minutes): used only for `POST /api/pair` to issue an origin-bound session token (valid for one hour).
- **Reader token** (valid for 60 minutes, read-only): restricted to non-browser local clients (`Origin` header absent) for reading `GET /api/snapshot` and `GET /api/diagnostics` from the latest active session. It cannot pair or modify bridge data.

Restarting the bridge renews both tokens and clears sessions. The **Disconnect agent** action stops delivery from that tab, with existing server data retained until expiry. In `AnnotectInspector`, bridge snapshots stay synchronized with the latest snapshot-bearing annotation across single-element, group/area, edit, delete, undo/redo, clear, session change, and bridge reconnect operations, clearing the bridge snapshot when no annotated snapshot remains.

A failed delivery leaves feedback in the inspector. After an expired or rejected session, the client attempts to pair on the next new delivery using its configured token. A restarted bridge requires its new pairing token.

Browser sessions must use the same allowed `Origin` used for pairing. Terminal/local reader clients authenticate reads with the dedicated reader token (without an `Origin` header) or pair and use their own session without an `Origin` header. Keep pairing, session, and reader tokens out of source control, logs, and browser exports.

## HTTP endpoints

Use the pairing credential only for `POST /api/pair`. For session snapshot and diagnostics writes/deletes/reads, set `Authorization: Bearer <session-token>`. For read-only non-browser reads from the latest active session, local clients may set `Authorization: Bearer <reader-token>` without an `Origin` header (`GET /api/snapshot` and `GET /api/diagnostics` only). JSON writes also require `Content-Type: application/json`.

| Method and path | Body | Successful response |
| --- | --- | --- |
| `GET /api/health` | Empty | `200` with `{ "status": "ok" }`. This route requires no bearer credential. |
| `POST /api/pair` | Empty | `201` with `sessionToken` and `expiresAt` in Unix milliseconds. |
| `POST /api/snapshot` | Element snapshot | `201` with `{ "saved": true }`. Replaces the latest snapshot in this session. |
| `GET /api/snapshot` | Empty | `200` with `{ "snapshot": ... }`. The value is `null` before the first write or after `DELETE`. |
| `DELETE /api/snapshot` | Empty | `200` with `{ "cleared": true }`. Clears the stored snapshot for this session without removing diagnostics. |
| `POST /api/diagnostics` | Console log or network failure | `201` with `{ "saved": true }`. |
| `GET /api/diagnostics` | Empty | `200` with `{ "logs": [], "networkFailures": [] }`, populated with retained records. |

For allowed browser origins, supported CORS preflights return `204`. Common failures include `400` for invalid JSON or payload fields, `401` for invalid or expired credentials, `403` for an origin, preflight, browser-origin reader-token, or read-only write rejection, `413` for oversized bodies, `415` for a missing or unsupported JSON media type, `429` for rate limits, and `503` when session capacity is reached. Application errors return a JSON `error` string.

### Payloads and retention

- **Element snapshot** contains `htmlTagName`, a `boundingRect` with `x`, `y`, `width`, and `height`, and a `computedStyles` string map. `id`, `cssClassName`, and `textContent` are optional. Text is capped at 200 characters. The capture helper redacts text from form controls, editable elements, and `data-annotect-private` regions, including when capturing an ancestor.
- **Console log** contains `level`, `message`, and a Unix millisecond `timestamp`. The HTTP API accepts `error` or `warn`. The browser interceptor captures `console.error`.
- **Network failure** contains `url`, `method`, `message`, a Unix millisecond `timestamp`, and an optional HTTP `status`. The API accepts canonical HTTP(S) URLs without credentials, query strings, or fragments.
- The bridge accepts JSON request bodies up to 32 KiB. It holds up to 32 active sessions. Each session has a 64 KiB payload budget and retains up to 10 console entries and five network failures. Limits are 30 pairing attempts per minute per bridge and 120 data requests per minute per session.

See the [shared types](../packages/protocol/src/types.ts) and [server validators](../packages/cli/src/validation.ts) for exact fields and validation.

## Stdio MCP integration

The `annotect` package exposes `npx annotect mcp [--port <port>]`. The command hosts the existing loopback bridge on port 4747 by default and uses `ANNOTECT_PORT` and `ANNOTECT_ALLOWED_ORIGINS`. Its default browser origins include localhost and 127.0.0.1 on ports 3000 and 5173. Pairing instructions are printed to stderr, and stdout is reserved for MCP messages. The `get_latest_snapshot` tool uses the bridge's read-only credential internally and returns the latest redacted element snapshot. Restarting the MCP process resets the bridge and credentials, following the same retention rules as the standalone bridge.
