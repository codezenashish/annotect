"use client";

import { useEffect, useState, type ReactNode } from "react";
import { TableOfContents } from "@/components/docs/table-of-contents";
import { Sidebar } from "@/components/sidebar";
import { docsSections } from "@/lib/docs-navigation";

export function DocsShell({ children }: { children: ReactNode }) {
  const [activeSectionId, setActiveSectionId] = useState(docsSections[0].id);

  useEffect(() => {
    const scrollRoot = document.getElementById("docs-scroll");
    if (!scrollRoot) return;

    const sections = docsSections
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null)
      .reverse();

    let scrollFrame = 0;
    const updateActiveSection = () => {
      cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => {
        const threshold = scrollRoot.getBoundingClientRect().top + 26;
        const remainingScroll = scrollRoot.scrollHeight - scrollRoot.clientHeight - scrollRoot.scrollTop;
        const atBottom = scrollRoot.scrollTop > 0 && remainingScroll <= 1;
        const section = atBottom
          ? sections[0]
          : sections.find((element) => element.getBoundingClientRect().top <= threshold);
        setActiveSectionId((section ?? sections.at(-1))?.id ?? "");
      });
    };

    const updateFromHash = () => {
      const section = sections.find(({ id }) => `#${id}` === window.location.hash);
      if (section) {
        section.scrollIntoView({ block: "start", behavior: "instant" });
      }
      updateActiveSection();
    };

    updateFromHash();
    scrollRoot.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    window.addEventListener("hashchange", updateFromHash);
    window.addEventListener("pageshow", updateFromHash);

    return () => {
      cancelAnimationFrame(scrollFrame);
      scrollRoot.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
      window.removeEventListener("hashchange", updateFromHash);
      window.removeEventListener("pageshow", updateFromHash);
    };
  }, []);

  return (
    <div id="docs-scroll" className="fixed inset-0 overflow-x-hidden overflow-y-auto motion-safe:scroll-smooth">
      <a
        href="#overview"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded-md focus:bg-background focus:p-3 focus:outline-2 focus:outline-ring"
      >
        Skip to content
      </a>
      <div className="mx-auto grid w-full max-w-4xl gap-8 px-5 py-8 sm:px-8 md:grid-cols-[10rem_minmax(0,1fr)] md:items-start md:gap-12 md:py-14 lg:max-w-6xl lg:grid-cols-[10rem_minmax(0,1fr)_12rem] lg:gap-8 xl:gap-12">
        <Sidebar activeId={activeSectionId} />
        <main id="docs-content" className="min-w-0 [overflow-wrap:anywhere] [&_[id]]:scroll-mt-6">
          {children}
        </main>
        <TableOfContents
          key={activeSectionId}
          contentId={activeSectionId}
          scrollRootId="docs-scroll"
        />
      </div>
    </div>
  );
}
