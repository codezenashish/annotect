"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface SectionHeading {
  id: string;
  label: string;
  level: "H2" | "H3" | "H4";
}

export function TableOfContents({ contentId, scrollRootId }: { contentId: string; scrollRootId: string }) {
  const titleId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const activeLinkRef = useRef<HTMLAnchorElement>(null);
  const [headings, setHeadings] = useState<SectionHeading[]>([]);
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    const content = document.getElementById(contentId);
    const scrollRoot = document.getElementById(scrollRootId);
    if (!content || !scrollRoot) return;

    const pageTitleId = content.getAttribute("aria-labelledby");
    const headingElements = Array.from(content.querySelectorAll<HTMLElement>("h2[id], h3[id], h4[id]"));
    const entries = headingElements.flatMap((heading): Array<SectionHeading & { element: HTMLElement }> => {
      const label = heading.textContent?.trim();
      if (!label || !heading.id || heading.id === pageTitleId) return [];
      return [{
        element: heading,
        id: heading.id,
        label,
        level: heading.tagName === "H4" ? "H4" : heading.tagName === "H3" ? "H3" : "H2",
      }];
    });

    let visibleEntries = entries;
    let scrollFrame = 0;
    const updateActiveHeading = () => {
      cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => {
        const scrollBounds = scrollRoot.getBoundingClientRect();
        const remainingScroll = scrollRoot.scrollHeight - scrollRoot.clientHeight - scrollRoot.scrollTop;
        const atBottom = scrollRoot.scrollTop > 0 && remainingScroll <= 1;

        if (atBottom) {
          const hashTarget = document.getElementById(window.location.hash.slice(1));
          const linkedEntry = visibleEntries.find(({ element }) =>
            (element === hashTarget || hashTarget?.contains(element)) &&
            element.getBoundingClientRect().top >= scrollBounds.top,
          );
          setActiveId(linkedEntry?.id ?? visibleEntries.at(-1)?.id ?? "");
          return;
        }

        let current = visibleEntries[0];
        for (const entry of visibleEntries) {
          const scrollMargin = parseFloat(getComputedStyle(entry.element).scrollMarginTop);
          if (entry.element.getBoundingClientRect().top > scrollBounds.top + scrollMargin + 2) break;
          current = entry;
        }
        setActiveId(current?.id ?? "");
      });
    };

    const updateHeadings = () => {
      visibleEntries = entries.filter(({ element }) => element.getClientRects().length > 0);
      setHeadings(visibleEntries);
      updateActiveHeading();
    };

    const layoutObserver = new ResizeObserver(updateHeadings);
    layoutObserver.observe(content);
    updateHeadings();
    scrollRoot.addEventListener("scroll", updateActiveHeading, { passive: true });
    window.addEventListener("hashchange", updateActiveHeading);
    window.addEventListener("pageshow", updateActiveHeading);

    return () => {
      cancelAnimationFrame(scrollFrame);
      layoutObserver.disconnect();
      scrollRoot.removeEventListener("scroll", updateActiveHeading);
      window.removeEventListener("hashchange", updateActiveHeading);
      window.removeEventListener("pageshow", updateActiveHeading);
    };
  }, [contentId, scrollRootId]);

  useEffect(() => {
    const list = listRef.current;
    const link = activeLinkRef.current;
    if (!list || !link) return;

    const listBounds = list.getBoundingClientRect();
    const linkBounds = link.getBoundingClientRect();
    if (linkBounds.bottom > listBounds.bottom) {
      list.scrollTop += linkBounds.bottom - listBounds.bottom;
    } else if (linkBounds.top < listBounds.top) {
      list.scrollTop -= listBounds.top - linkBounds.top;
    }
  }, [activeId]);

  if (headings.length === 0) return null;

  return (
    <aside className="hidden min-w-0 lg:sticky lg:top-8 lg:block">
      <nav aria-labelledby={titleId} className="flex max-h-[calc(100svh-4rem)] flex-col">
        <h2 id={titleId} className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground">ON THIS PAGE</h2>
        <ul ref={listRef} className="overflow-y-auto overscroll-contain pr-1">
          {headings.map(({ id, label, level }) => {
            const isActive = id === activeId;
            return (
              <li key={id}>
                <a
                  ref={isActive ? activeLinkRef : undefined}
                  href={`#${encodeURIComponent(id)}`}
                  aria-current={isActive ? "location" : undefined}
                  className={cn(
                    "block border-l py-1.5 pr-1 text-xs leading-snug break-words text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    level === "H2" ? "pl-3" : level === "H3" ? "pl-6" : "pl-9",
                    isActive ? "border-primary/60 font-semibold text-foreground" : "border-border",
                  )}
                >
                  {label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
