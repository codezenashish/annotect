# Annotect MCP

Local stdio MCP server for Annotect. Requires Node.js 22.12 or newer on a supported release line. This private workspace provides the MCP implementation included in the public `annotect` package. From an app with Annotect installed, configure your agent to launch the server.

```sh
npx annotect mcp
```

The server starts a loopback bridge on port 4747 and prints a short-lived pairing token to stderr. In Annotect, open **Settings → Integrations**, enter the token, and select **Connect agent**. Annotate an element and call the read-only `get_latest_snapshot` tool. Feedback comments stay in the browser.

For custom ports, allowed development origins, and session behavior, see the [API reference](https://github.com/codezenashish/visor/blob/HEAD/docs/API.md#stdio-mcp-integration). MIT licensed.
