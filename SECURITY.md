# Security policy

## Reporting a vulnerability

Open the repository's [Security advisories page](https://github.com/codezenashish/visor/security/advisories) and choose **Report a vulnerability** if available. If the option is unavailable, open a blank issue from the [issue chooser](https://github.com/codezenashish/visor/issues/new/choose) titled “Private security contact requested.” Keep the vulnerability details private until a maintainer provides a reporting channel.

In a private report, include the affected revision, environment, impact, and a minimal reproduction. Remove live pairing tokens, session credentials, private page content, and personal data. Coordinate public disclosure with the maintainers.

## Scope and handling

PageProbe is under development. Report issues against the current revision and include the commit SHA. There is no published support schedule.

The HTTP bridge is designed for local development. Keep it on loopback and restrict configured browser origins to development apps you trust. Treat pairing and session tokens as secrets. Diagnostics may contain sensitive log text or URL paths even after redaction. Enable capture only in an appropriate development environment and mark sensitive regions with `data-pageprobe-private`. See the [API reference](docs/API.md) for authentication, redaction, and retention details.
