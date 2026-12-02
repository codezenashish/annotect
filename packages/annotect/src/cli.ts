#!/usr/bin/env node
import { readFileSync } from "node:fs";

const [command, ...args] = process.argv.slice(2);

try {
  if (command === "mcp") {
    const { runMcp } = await import("annotect-mcp");
    const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    await runMcp(args, version);
  } else if (command === "--help" || command === "-h") {
    console.log("Usage: annotect [bridge | mcp] [--port <1–65535>]");
  } else {
    const { runBridge } = await import("@annotect/cli");
    runBridge(command === "bridge" ? args : process.argv.slice(2));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not start Annotect.");
  process.exitCode = 1;
}
