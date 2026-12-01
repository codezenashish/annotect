import { Children, cloneElement, isValidElement, type ComponentPropsWithoutRef, type ReactElement, type ReactNode } from "react";
import { CodeBlock } from "./code-block";
import { cn } from "@/lib/utils";

export function DocSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-heading`} className="mt-12 space-y-6 border-t border-border pt-8">
      <h2 id={`${id}-heading`} className="heading">{title}</h2>
      {children}
    </section>
  );
}

export function DocTopic({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return <div id={id} tabIndex={-1} className={cn("space-y-3", className)}>{children}</div>;
}

export function SmallText({ children }: { children: ReactNode }) {
  return <div className="small-text leading-relaxed [&_p]:[font-size:inherit]">{children}</div>;
}

export function Callout({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <aside className={cn("border-l-2 border-border pl-4", className)}>
      {title ? <p className="small-text mb-1 font-semibold text-foreground">{title}</p> : null}
      <SmallText>{children}</SmallText>
    </aside>
  );
}

export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="small-text cursor-pointer font-semibold">{label}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

export function DocTable({ label, children }: { label: string; children: ReactElement<ComponentPropsWithoutRef<"table">> }) {
  return isValidElement(children) ? cloneElement(children, { "aria-label": label }) : children;
}

export function MdxTable({ className, ...props }: ComponentPropsWithoutRef<"table">) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card text-card-foreground">
      <table {...props} className={cn("w-full table-fixed border-collapse text-left text-sm leading-relaxed", className)} />
    </div>
  );
}

export function MdxCell({ className, ...props }: ComponentPropsWithoutRef<"td">) {
  return <td {...props} className={cn("px-2 py-2 align-top break-words sm:px-3", className)} />;
}

export function MdxRow({ children, className, ...props }: ComponentPropsWithoutRef<"tr">) {
  const cells = Children.toArray(children).filter((child) => typeof child !== "string" || child.trim());
  return (
    <tr {...props} className={cn("border-t border-border", className)}>
      {Children.map(cells, (child, index) =>
        index === 0 && isValidElement<ComponentPropsWithoutRef<"td">>(child) && child.type === MdxCell
          ? <th scope="row" className="px-2 py-2 align-top font-medium [overflow-wrap:anywhere] sm:px-3">{child.props.children}</th>
          : child,
      )}
    </tr>
  );
}

type PrettyFigureProps = ComponentPropsWithoutRef<"figure"> & { "data-rehype-pretty-code-figure"?: string };
type PrettyCaptionProps = { "data-rehype-pretty-code-title"?: string; children?: ReactNode };
type PrettyPreProps = ComponentPropsWithoutRef<"pre">;

function readNodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(readNodeText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return readNodeText(node.props.children);
  return "";
}

export function MdxFigure({ children, ...props }: PrettyFigureProps) {
  if (!Object.hasOwn(props, "data-rehype-pretty-code-figure")) {
    return <figure {...props}>{children}</figure>;
  }

  const blocks = Children.toArray(children);
  const title = blocks.find((node) =>
    isValidElement<PrettyCaptionProps>(node) && Object.hasOwn(node.props, "data-rehype-pretty-code-title"),
  );
  const rawLabel = isValidElement<PrettyCaptionProps>(title) ? readNodeText(title.props.children).trim() : "";
  const label = rawLabel || "Code example";

  return (
    <CodeBlock label={label}>
      {blocks.filter((block) => block !== title).map((block) =>
        isValidElement<PrettyPreProps>(block) && block.type === MdxPre
          ? cloneElement(block, { "aria-label": label })
          : block,
      )}
    </CodeBlock>
  );
}

export function MdxPre({ className, tabIndex = 0, ...props }: ComponentPropsWithoutRef<"pre">) {
  return <pre {...props} className={cn("overflow-x-auto whitespace-pre p-3 font-mono text-sm leading-relaxed [overflow-wrap:normal]", className)} tabIndex={tabIndex} />;
}
