import { chmod, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const packageDir = fileURLToPath(new URL("../", import.meta.url));
const distDir = path.join(packageDir, "dist");
// Keep the compiled module graph and declarations together so TypeScript,
// bundlers, and Node all resolve the same package-local paths.
const workspaces = new Map([
  ["@annotect/react", ["react", "browser/react"]],
  ["@annotect/core", ["core", "browser/core"]],
  ["@annotect/protocol", ["protocol", "shared/protocol"]],
  ["@annotect/cli", ["cli", "node/cli"]],
  ["annotect-mcp", ["annotect-mcp", "node/mcp"]],
]);

const manifest = JSON.parse(await readFile(path.join(packageDir, "package.json"), "utf8"));

async function writeModule(source, destination) {
  let code = await readFile(source, "utf8");
  const { importedFiles } = ts.preProcessFile(code, true);

  for (const { fileName, pos } of importedFiles.reverse()) {
    const workspace = workspaces.get(fileName);
    if (!workspace) {
      if (fileName.startsWith("@annotect/")) throw new Error(`Unmapped workspace import ${fileName} in ${source}`);
      continue;
    }
    const entry = path.join(distDir, workspace[1], "index.js");
    const relative = path.relative(path.dirname(destination), entry).split(path.sep).join("/");
    const specifier = relative.startsWith("../") ? relative : `./${relative}`;
    const start = pos + 1;
    const end = start + fileName.length;
    if (code.slice(start, end) !== fileName) throw new Error(`Could not rewrite ${fileName} in ${source}`);
    code = code.slice(0, start) + specifier + code.slice(end);
  }

  await writeFile(destination, code);
}

for (const [directory, output] of workspaces.values()) {
  const workspace = path.resolve(packageDir, "..", directory);
  const { dependencies } = JSON.parse(await readFile(path.join(workspace, "package.json"), "utf8"));
  for (const [name, range] of Object.entries(dependencies ?? {})) {
    if (!workspaces.has(name) && manifest.dependencies[name] !== range) {
      throw new Error(`Match the ${directory} runtime dependency ${name}@${range} in annotect/package.json`);
    }
  }

  const sourceDir = path.join(workspace, "dist");
  const outputDir = path.join(distDir, output);
  await mkdir(outputDir, { recursive: true });
  for (const name of await readdir(sourceDir)) {
    const source = path.join(sourceDir, name);
    const destination = path.join(outputDir, name);
    if (/\.(js|d\.ts)$/.test(name)) await writeModule(source, destination);
    if (name.endsWith(".css")) await copyFile(source, destination);
  }
}

for (const name of ["index.js", "index.d.ts", "cli.js"]) {
  const file = path.join(distDir, name);
  await writeModule(file, file);
}
await rm(path.join(distDir, "cli.d.ts"));
await chmod(path.join(distDir, "cli.js"), 0o755);
