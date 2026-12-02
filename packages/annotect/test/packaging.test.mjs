import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const packageDir = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(packageDir, "package.json"), "utf8"));

test("the public package contains both entry points, declarations, and CSS", () => {
  const packResult = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], {
    cwd: packageDir,
    encoding: "utf8",
  }));
  const [archive] = Array.isArray(packResult) ? packResult : Object.values(packResult);
  const files = new Set(archive.files.map(({ path }) => `./${path}`));
  for (const target of [
    "./LICENSE",
    "./README.md",
    ...Object.values(manifest.exports["."]),
    ...Object.values(manifest.exports["./bridge"].node),
    manifest.exports["./tokens.css"],
    manifest.bin.annotect,
    "./dist/node/mcp/index.js",
  ]) {
    assert.ok(files.has(target), `Missing ${target}`);
  }
  assert.ok([...files].every((file) =>
    /^\.\/(?:LICENSE|README\.md|package\.json|dist\/(?:[\w-]+\/)*[\w.-]+\.(?:js|d\.ts|css))$/.test(file),
  ));
  assert.ok(Object.keys(manifest.dependencies).every((name) =>
    !name.startsWith("@annotect/") && name !== "annotect-mcp",
  ));
  const bin = path.join(packageDir, manifest.bin.annotect);
  assert.match(readFileSync(bin, "utf8"), /^#!\/usr\/bin\/env node\n/);
  if (process.platform !== "win32") assert.notEqual(statSync(bin).mode & 0o111, 0);
});

test("the browser entry and its types resolve without Node or MCP modules", () => {
  const publicEntry = manifest.exports["."];
  const pending = [publicEntry.import, publicEntry.types].map((file) => path.join(packageDir, file));
  const visited = new Set();
  const browserPackages = new Set(["react", "react-dom", "@hugeicons/core-free-icons", "@hugeicons/react", "motion"]);

  for (const file of pending) {
    if (visited.has(file)) continue;
    visited.add(file);
    const { importedFiles } = ts.preProcessFile(readFileSync(file, "utf8"), true);
    for (const { fileName } of importedFiles) {
      if (fileName.startsWith(".")) {
        const target = path.resolve(path.dirname(file), fileName);
        const relative = path.relative(packageDir, target).split(path.sep).join("/");
        assert.match(relative, /^dist\/(?:browser|shared)\//);
        pending.push(file.endsWith(".d.ts") ? target.replace(/\.js$/, ".d.ts") : target);
      } else {
        const [first, second] = fileName.split("/");
        const packageName = first.startsWith("@") ? `${first}/${second}` : first;
        assert.ok(browserPackages.has(packageName), `Unexpected browser import ${fileName} in ${file}`);
      }
    }
  }
});
