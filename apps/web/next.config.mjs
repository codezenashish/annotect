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

const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
    rehypePlugins: [
      ["rehype-slug", { prefix: "heading-" }],
      ["rehype-pretty-code", { theme: { light: "github-light", dark: "github-dark" }, keepBackground: false, grid: false }],
    ],
  },
});

export default withMDX(nextConfig);
