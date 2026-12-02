import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const protocolDir = path.resolve(packageDir, "../protocol");

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

async function inspectPack(dir) {
  const { stdout } = await execFileAsync("npm", ["pack", "--dry-run", "--json"], { cwd: dir });
  const parsed = JSON.parse(stdout);
  const entry = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  return entry.files.map((file) => file.path);
}

function assertCleanCompiledPackage(dir) {
  const pkg = readJson(path.join(dir, "package.json"));
  assert.equal(pkg.private, true);
  assert.equal(pkg.license, "MIT");
  assert.equal(pkg.sideEffects, false);
  assert.deepEqual(pkg.files, ["dist", "LICENSE"]);
  assert.deepEqual(pkg.exports["."], {
    types: "./dist/index.d.ts",
    import: "./dist/index.js",
  });

  const srcStems = new Set(
    readdirSync(path.join(dir, "src"))
      .filter((name) => name.endsWith(".ts"))
      .map((name) => name.slice(0, -3)),
  );
  const distFiles = readdirSync(path.join(dir, "dist"));
  assert.ok(distFiles.includes("index.js"));
  assert.ok(distFiles.includes("index.d.ts"));

  for (const file of distFiles) {
    const stem = file.replace(/\.(d\.ts\.map|d\.ts|js\.map|js)$/, "");
    assert.ok(srcStems.has(stem), `Unexpected orphan dist artifact in ${pkg.name}: dist/${file}`);
    if (file.endsWith(".map")) {
      const map = readJson(path.join(dir, "dist", file));
      assert.equal(map.sourcesContent, undefined, `Unexpected sourcesContent in dist/${file}`);
    }
  }
}

test("@annotect/protocol and @annotect/core manifests, dist artifacts, and pack lists stay clean", async () => {
  assertCleanCompiledPackage(protocolDir);
  assertCleanCompiledPackage(packageDir);

  for (const dir of [protocolDir, packageDir]) {
    const packedFiles = await inspectPack(dir);
    assert.ok(packedFiles.includes("package.json"));
    assert.ok(packedFiles.includes("LICENSE"));
    for (const file of packedFiles) {
      assert.ok(
        file === "package.json" || file === "LICENSE" || file === "README.md" || file.startsWith("dist/"),
        `Unexpected packed file in ${dir}: ${file}`,
      );
      assert.ok(!file.startsWith(".turbo/"), `Unexpected .turbo artifact: ${file}`);
      assert.ok(!file.startsWith("src/"), `Unexpected src artifact: ${file}`);
      assert.ok(!file.startsWith("test/"), `Unexpected test artifact: ${file}`);
    }
  }
});
