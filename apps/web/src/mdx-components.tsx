import type { MDXComponents } from "mdx/types";
import { CodeBlock } from "@/components/docs/code-block";
import {
  Callout,
  Disclosure,
  DocSection,
  DocTable,
  DocTopic,
  MdxCell,
  MdxFigure,
  MdxPre,
  MdxRow,
  MdxTable,
  SmallText,
} from "@/components/docs/mdx-layout";
import { DocsTabs } from "@/components/docs/docs-tabs";
import { AnnotectShowcase } from "@/components/web-animation";
import { cn } from "@/lib/utils";

const components = {
  h3: ({ className, ...props }) => <h3 {...props} className={cn("subheading", className)} />,
  p: ({ className, ...props }) => <p {...props} className={cn("body-text leading-relaxed", className)} />,
  a: ({ className, ...props }) => <a {...props} className={cn("text-primary underline underline-offset-4", className)} />,
  strong: ({ className, ...props }) => <strong {...props} className={cn("font-semibold", className)} />,
  ul: ({ className, ...props }) => <ul {...props} className={cn("small-text list-disc space-y-2 pl-5 leading-relaxed", className)} />,
  ol: ({ className, ...props }) => <ol {...props} className={cn("body-text list-decimal space-y-1.5 pl-5 leading-relaxed text-foreground marker:text-muted-foreground", className)} />,
  code: ({ className, ...props }) => {
    const isCodeBlock = Object.hasOwn(props, "data-theme") || Object.hasOwn(props, "data-language");
    return <code {...props} className={cn(!isCodeBlock && "[overflow-wrap:anywhere]", className)} />;
  },
  figure: MdxFigure,
  pre: MdxPre,
  table: MdxTable,
  thead: ({ className, ...props }) => <thead {...props} className={cn("bg-secondary text-secondary-foreground [&_tr]:border-t-0", className)} />,
  tr: MdxRow,
  th: ({ className, ...props }) => <th {...props} scope="col" className={cn("px-2 py-2 font-semibold break-words sm:px-3", className)} />,
  td: MdxCell,
  Callout,
  CodeBlock,
  Disclosure,
  DocSection,
  DocTable,
  DocTopic,
  DocsTabs,
  SmallText,
  AnnotectShowcase,
} satisfies MDXComponents;

export function useMDXComponents(): MDXComponents {
  return components;
}
