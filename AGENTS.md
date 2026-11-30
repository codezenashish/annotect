# Agent guide

- Use the workspace manifests, source, and tests as evidence for implemented behavior. Check [Architecture](docs/ARCHITECTURE.md) for package boundaries and [Roadmap](docs/ROADMAP.md) for proposals.
- Keep the local-development security model intact. Review [Security](SECURITY.md) and [API](docs/API.md) before changing bridge routes, credentials, origins, or retained data.
- Match existing TypeScript and ESM conventions. Preserve explicit `.js` extensions on relative imports in NodeNext packages. Reuse shared types and constants across client and server.
- Use the checked-in [testing commands](docs/TESTING.md). Report unverified behavior separately from checks that ran.
- Route documentation changes to the canonical file. Put current capabilities in [Features](docs/FEATURES.md), future work in [Roadmap](docs/ROADMAP.md), and consumer-facing changes in [Changelog](CHANGELOG.md).
- Keep tokens, private captures, generated build output, and unrelated formatting out of changes.
