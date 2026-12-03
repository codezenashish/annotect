"use client";

import { ArrowDown01Icon, GithubIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRef, useState } from "react";
import { docsResources, docsSections, repositoryUrl } from "@/lib/docs-navigation";
import { cn } from "@/lib/utils";

const linkClass = "flex min-h-11 items-center rounded-sm py-1 text-sm leading-snug text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=location]:font-semibold aria-[current=location]:text-primary md:min-h-8";
const footerLinkClass = "inline-flex min-h-11 items-center rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:min-h-8";

export function Sidebar({ activeId }: { activeId: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  return (
    <aside
      className="min-w-0 md:sticky md:top-8 md:max-h-[calc(100svh-4rem)] md:overflow-y-auto md:px-1"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !menuOpen) return;
        setMenuOpen(false);
        menuButton.current?.focus();
      }}
    >
      <button
        ref={menuButton}
        type="button"
        className="flex min-h-11 w-full items-center justify-between border-b border-border text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:hidden"
        aria-controls="docs-navigation"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        Documentation
        <HugeiconsIcon icon={ArrowDown01Icon} size={16} aria-hidden="true" className={cn(menuOpen && "rotate-180")} />
      </button>
      <nav
        id="docs-navigation"
        aria-label="Project navigation"
        className={cn("pt-2 md:block md:py-1", menuOpen ? "block" : "hidden")}
      >
        <ul>
          {docsSections.map(({ id, label }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={activeId === id ? "location" : undefined}
                className={linkClass}
                onClick={() => setMenuOpen(false)}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-border pt-3">
          <h2 className="text-xs font-semibold text-muted-foreground">Resources</h2>
          <ul className="mt-1">
            {docsResources.map(({ label, href }) => (
              <li key={label}><a href={href} className={linkClass}>{label}</a></li>
            ))}
          </ul>
        </div>
        <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <a href="https://www.npmjs.com/package/annotect" aria-label="Annotect on npm" className={cn(footerLinkClass, "underline decoration-dotted underline-offset-4")}>
            npm
          </a>
          <span aria-hidden="true">·</span>
          <a href={repositoryUrl} aria-label="Visor on GitHub" className={cn(footerLinkClass, "min-w-11 justify-center md:min-w-6")}>
            <HugeiconsIcon icon={GithubIcon} size={18} aria-hidden="true" />
          </a>
        </div>
      </nav>
    </aside>
  );
}
