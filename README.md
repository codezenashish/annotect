# Annotect

Annotect adds an in-app development inspector to React apps. Open the floating toolbar to inspect element bounds and styles, annotate elements, and send element snapshots or opt-in browser diagnostics through a local HTTP bridge. The npm package includes the React inspector, the local bridge, and the stdio MCP server.

## Install in a React app

Once v0.1.0 is published, install Annotect alongside React and React DOM 18 or 19.

```sh
npm install annotect -D
```

```tsx
import { Annotect } from "annotect";

export function DevelopmentTools() {
  return <Annotect />;
}
```

Mount `<DevelopmentTools />` once alongside your app. In Next.js App Router, it can go inside the root layout’s `<body>`. Annotect mounts its inspector after hydration when the bundler sets `process.env.NODE_ENV` to `development`. Keep development dependencies installed during your build if you use a static import.

Start the MCP server from your app with `npx annotect mcp`. In Annotect, open **Settings → Integrations** and use the pairing token printed by the command. See the [API reference](docs/API.md#stdio-mcp-integration) for configuration.

## Build the workspace

Use Node.js 22.13 or newer on a supported release line, pnpm 9.12.3, and a modern browser. From the repository root, install and build the workspace.

```sh
pnpm install
pnpm build
```

## Run the marketing site locally

Start the marketing site and open the URL printed by Next.js.

```sh
pnpm dev --filter @annotect/web
```

Use the bottom-right toolbar to inspect, annotate, and export feedback on the site or in its sample dashboard. For bridge pairing and diagnostics in your own app, see the [API reference](docs/API.md#bridge-configuration).

## Documentation

- [Features](docs/FEATURES.md) covers the current workflow and its limits.
- [Architecture](docs/ARCHITECTURE.md) describes packages, technologies, data flow, and design decisions.
- [API reference](docs/API.md) covers React integration and the HTTP bridge.
- [Testing](docs/TESTING.md) lists automated checks and manual smoke tests.
- [Roadmap](docs/ROADMAP.md) tracks pending work and proposed milestones.
- [Changelog](CHANGELOG.md) records user-facing changes.

## Project policies

See [Contributing](CONTRIBUTING.md), the [Code of Conduct](CODE_OF_CONDUCT.md), and the [Security Policy](SECURITY.md). Annotect is licensed under the [MIT License](LICENSE).
