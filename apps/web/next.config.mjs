import { fileURLToPath } from "node:url";
import createMDX from "@next/mdx";

/** @type {import("next").NextConfig} */
const nextConfig = {
  agentRules: false,
  pageExtensions: ["ts", "tsx", "js", "jsx", "mdx"],
  async headers() {
    return [{
      source: "/showcase",
      headers: [{ key: "Content-Security-Policy", value: "sandbox allow-scripts allow-downloads allow-forms; form-action 'none'" }],
    }];
  },
};

const codeTheme = {
  name: "annotect-dark",
  type: "dark",
  colors: {
    "editor.background": "#111111",
    "editor.foreground": "#e6e6e6",
  },
  tokenColors: [
    { scope: ["keyword", "storage"], settings: { foreground: "#c18cff" } },
    { scope: ["string", "constant.character.escape"], settings: { foreground: "#53cfc2" } },
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "#898989" } },
    { scope: ["keyword.operator"], settings: { foreground: "#e6e6e6" } },
  ],
};

const withMDX = createMDX({
  extension: /\.mdx?$/,
  options: {
    remarkPlugins: ["remark-gfm"],
    rehypePlugins: [
      ["rehype-slug", { prefix: "heading-" }],
      [fileURLToPath(new URL("./changelog-layout.mjs", import.meta.url))],
      ["rehype-pretty-code", { theme: { dark: codeTheme, light: "github-light" }, keepBackground: false, grid: false, defaultLang: { block: "plaintext" } }],
    ],
  },
});

export default withMDX(nextConfig);
