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

test("@annotect/react manifest, style .d.ts types, orphan-free dist, and pack list stay clean", async () => {
  const pkg = readJson(path.join(packageDir, "package.json"));
  assert.equal(pkg.private, true);
  assert.equal(pkg.license, "MIT");
  assert.deepEqual(pkg.files, ["dist", "LICENSE"]);
  assert.deepEqual(pkg.sideEffects, ["./dist/annotation.css", "*.css"]);
  assert.equal(pkg.exports["./tokens.css"], "./dist/annotation.css");
  assert.deepEqual(pkg.exports["."], {
    types: "./dist/index.d.ts",
    import: "./dist/index.js",
  });

  const srcStems = new Set(
    readdirSync(path.join(packageDir, "src"))
      .filter((name) => name.endsWith(".ts") || name.endsWith(".tsx"))
      .map((name) => name.replace(/(\.d\.ts|\.tsx?)$/, "")),
  );
  srcStems.add("annotation");
  srcStems.add("designTokens");

  const distDir = path.join(packageDir, "dist");
  const distFiles = readdirSync(distDir);
  assert.ok(distFiles.includes("annotation.css"));
  assert.ok(distFiles.includes("designTokens.js"));
  assert.ok(distFiles.includes("designTokens.d.ts"));

  for (const legacyOrphan of ["bridge.js", "client.js", "diagnostics.js", "inspectionGeometry.js"]) {
    assert.ok(!distFiles.includes(legacyOrphan), `Stale orphan dist file must not exist: ${legacyOrphan}`);
  }

  for (const file of distFiles) {
    if (file === "annotation.css") continue;
    const stem = file.replace(/\.(d\.ts\.map|d\.ts|js\.map|js)$/, "");
    assert.ok(srcStems.has(stem), `Unexpected orphan dist artifact in @annotect/react: dist/${file}`);
    if (file.endsWith(".map")) {
      const map = readJson(path.join(distDir, file));
      assert.equal(map.sourcesContent, undefined, `Unexpected sourcesContent in dist/${file}`);
    }
  }

  const styleDeclarations = [
    "annotationStyles.d.ts",
    "hoverInspectorStyles.d.ts",
    "inspectToolbarStyles.d.ts",
    "outlineStyles.d.ts",
    "preferencesPanelStyles.d.ts",
    "settingsStyles.d.ts",
  ];
  for (const declarationFile of styleDeclarations) {
    const filePath = path.join(distDir, declarationFile);
    const size = statSync(filePath).size;
    const text = readFileSync(filePath, "utf8");
    assert.ok(size < 250, `${declarationFile} should emit compact ': string' types, got ${size} bytes`);
    assert.match(text, /: string;/, `${declarationFile} must annotate style export as string`);
  }

  const { stdout } = await execFileAsync("npm", ["pack", "--dry-run", "--json"], { cwd: packageDir });
  const parsed = JSON.parse(stdout);
  const entry = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  const packedFiles = entry.files.map((file) => file.path);
  assert.ok(packedFiles.includes("package.json"));
  assert.ok(packedFiles.includes("LICENSE"));
  assert.ok(packedFiles.includes("dist/annotation.css"));
  assert.ok(packedFiles.includes("dist/designTokens.d.ts"));
  for (const file of packedFiles) {
    assert.ok(
      file === "package.json" || file === "LICENSE" || file === "README.md" || file.startsWith("dist/"),
      `Unexpected packed file in @annotect/react: ${file}`,
    );
  }
});
