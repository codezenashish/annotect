# Roadmap

The [features guide](FEATURES.md) tracks what the repository implements today. These milestones are proposed and have no release dates.

| Status | Work | Completion criteria |
| --- | --- | --- |
| **Implemented** | Local bridge hardening | Loopback binding, scoped origins, pairing, separate session credentials, bounded storage, and opt-in diagnostics. See the [API](API.md). |
| **Pending · P1** | Stabilize inspector behavior | Verify keyboard and focus handling, teardown, nested scrolling, transformed elements, and host CSS interactions. Consolidate geometry updates and reduce repeated animation scans. |
| **Planned · P1** | Framework-independent inspector | Build on the existing TypeScript core by moving inspection lifecycle out of React and isolating overlay styles with Shadow DOM. Validate plain HTML and React/Next.js first, followed by Vue, Angular, and Svelte. |
| **Planned · P1** | Structured feedback and AI integration | Validate the existing read-only MCP tool in target coding agents and evaluate additional structured feedback workflows. |
| **Planned · P2** | Distribution and release checks | Resolve npm naming and ownership, then verify tarballs, supported environments, browser and CLI entry points, package size, and production exclusion in CI. |
| **Deferred** | Persistence, remote deployment, screenshots, and browser extensions | Revisit when concrete retention, collaboration, image capture, or host integration requirements justify the added scope. |

SQLite, a richer HTTP framework, and framework-native adapters can be reconsidered if their requirements emerge. The current bridge and UI migration do not depend on them.
