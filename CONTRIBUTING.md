# Contributing to PageProbe

Follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues using the [private reporting guidance](SECURITY.md).

## Issues and pull requests

- Use the [issue chooser](https://github.com/codezenashish/visor/issues/new/choose) for bugs and proposals. Include the affected package, revision, and environment when relevant.
- For a bug, provide the smallest reproducible case with expected and actual behavior. Remove credentials, private page content, and sensitive diagnostics.
- For a proposal that changes the public API, adds a dependency, or expands browser or network access, explain the use case and trade-offs before implementation.
- Keep pull requests focused. Describe user-visible changes and compatibility impact, list the checks you ran, and include a screenshot or recording for visible UI changes when useful.
- Update the canonical docs and the [changelog](CHANGELOG.md) for user-facing changes. Use **Unreleased** until a release is published.

## Development

Follow the [README setup](README.md#build-the-workspace), then use the [testing guide](docs/TESTING.md) to choose checks for the changed packages. Read the [architecture overview](docs/ARCHITECTURE.md) before changing package boundaries or data flow. Keep generated output, local tokens, and unrelated formatting out of contributions.
