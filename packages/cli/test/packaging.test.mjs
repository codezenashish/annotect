import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

test("@annotect/cli manifest, executable bin, dist artifacts, and pack list stay clean", async () => {
  const pkg = readJson(path.join(packageDir, "package.json"));
  assert.equal(pkg.private, true);
  assert.equal(pkg.license, "MIT");
  assert.deepEqual(pkg.files, ["dist", "LICENSE"]);
  assert.deepEqual(pkg.bin, { annotect: "./dist/index.js" });
  assert.deepEqual(pkg.exports["."], {
    types: "./dist/index.d.ts",
    import: "./dist/index.js",
  });

  const binPath = path.join(packageDir, "dist/index.js");
  const binContent = readFileSync(binPath, "utf8");
  assert.ok(binContent.startsWith("#!/usr/bin/env node\n"), "CLI entrypoint must retain node shebang");
  if (process.platform !== "win32") {
    const mode = statSync(binPath).mode;
    assert.notEqual(mode & 0o111, 0, "CLI entrypoint dist/index.js must be executable");
  }

  const srcStems = new Set(
    readdirSync(path.join(packageDir, "src"))
      .filter((name) => name.endsWith(".ts"))
      .map((name) => name.slice(0, -3)),
  );
  for (const file of readdirSync(path.join(packageDir, "dist"))) {
    const stem = file.replace(/\.(d\.ts\.map|d\.ts|js\.map|js)$/, "");
    assert.ok(srcStems.has(stem), `Unexpected orphan dist artifact in @annotect/cli: dist/${file}`);
    if (file.endsWith(".map")) {
      const map = readJson(path.join(packageDir, "dist", file));
      assert.equal(map.sourcesContent, undefined, `Unexpected sourcesContent in dist/${file}`);
    }
  }

  const { stdout } = await execFileAsync("npm", ["pack", "--dry-run", "--json"], { cwd: packageDir });
  const parsed = JSON.parse(stdout);
  const entry = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  const packedFiles = entry.files.map((file) => file.path);
  assert.ok(packedFiles.includes("package.json"));
  assert.ok(packedFiles.includes("LICENSE"));
  assert.ok(packedFiles.includes("dist/index.js"));
  for (const file of packedFiles) {
    assert.ok(
      file === "package.json" || file === "LICENSE" || file === "README.md" || file.startsWith("dist/"),
      `Unexpected packed file in @annotect/cli: ${file}`,
    );
  }
});
