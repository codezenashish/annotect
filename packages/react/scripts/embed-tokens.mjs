import { readFile, writeFile } from "node:fs/promises";

const stylesheet = await readFile(new URL("../dist/annotation.css", import.meta.url), "utf8");
const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
await writeFile(new URL("../dist/designTokens.js", import.meta.url),
  `export const designTokens = ${JSON.stringify(stylesheet)};\nexport const pageProbeVersion = ${JSON.stringify(version)};\n`);
await writeFile(new URL("../dist/designTokens.d.ts", import.meta.url),
  `export const designTokens: string;\nexport const pageProbeVersion: string;\n`);
