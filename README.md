# Visor

Visor adds an in-app development inspector to React apps. Open the floating toolbar to inspect element bounds and styles, annotate elements, and send element snapshots or opt-in browser diagnostics through a local HTTP bridge. The workspace packages use the scope `@visor/*`.

Visor is in development. The packages are currently private workspace packages. The local stdio MCP server can read the latest paired snapshot. Framework-independent embedding and broader agent support are on the [roadmap](docs/ROADMAP.md).

## Build the workspace

Use Node.js 22.12 or newer on a supported release line, pnpm 9.12.3, and a modern browser. From the repository root, install and build the workspace.

```sh
pnpm install
pnpm build
```

## Run the local demo

If you have the local demo fixture at `examples/react-vite`, start it and open the URL printed by Vite. The root dev task builds workspace dependencies before starting the example.

```sh
pnpm dev
```

Click the floating Visor icon, select an element, and add a comment. Click a numbered marker to edit or remove its comment.

For server-backed snapshots or diagnostics, start the bridge in another terminal.

```sh
pnpm --filter @visor/cli start
```

Paste the terminal's pairing token into the demo and select **Pair bridge**. Diagnostics have a separate opt-in. The [API reference](docs/API.md#bridge-configuration) covers custom development origins, token expiry, and direct HTTP access.

## Documentation

- [Features](docs/FEATURES.md) covers the current workflow and its limits.
- [Architecture](docs/ARCHITECTURE.md) describes packages, technologies, data flow, and design decisions.
- [API reference](docs/API.md) covers React integration and the HTTP bridge.
- [Testing](docs/TESTING.md) lists automated checks and manual smoke tests.
- [Roadmap](docs/ROADMAP.md) tracks pending work and proposed milestones.
- [Changelog](CHANGELOG.md) records user-facing changes.

## Project policies

See [Contributing](CONTRIBUTING.md), the [Code of Conduct](CODE_OF_CONDUCT.md), and the [Security Policy](SECURITY.md). PageProbe is licensed under the [MIT License](LICENSE).
