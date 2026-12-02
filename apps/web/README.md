# Web

Next.js App Router workspace for the Annotect marketing site. The homepage lives in `src/app/page.tsx`.

From the repository root, run `pnpm --filter @annotect/web dev` and open http://localhost:3000.

The current technical guides live in [docs](../../docs/ARCHITECTURE.md).

Marketing documentation lives in `src/content/docs/`. The homepage imports the MDX guides in sidebar order. Keep the existing anchor IDs in `src/lib/docs-navigation.ts` aligned with the content. Use fenced code with `title="…"` for highlighting and copy controls, and GFM tables inside `<DocTable>` for labeled tables. Shared MDX components are registered in `src/mdx-components.tsx`.
