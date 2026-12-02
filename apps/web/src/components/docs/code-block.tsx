"use client";

import { Copy01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function CodeBlock({ label, children }: { label: string; children: ReactNode }) {
  const source = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");

  async function copyCode() {
    const code = source.current?.querySelector("pre > code");
    if (!code) return;
    const lines = code.querySelectorAll(":scope > [data-line]");
    const text = lines.length
      ? Array.from(lines, (line) => line.textContent ?? "").join("\n")
      : code.textContent ?? "";

    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied.");
    } catch {
      const selection = window.getSelection();
      if (!selection) {
        setMessage("Clipboard unavailable. Select the code to copy it manually.");
        return;
      }

      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      setMessage("Clipboard unavailable. Code selected for manual copying.");
    }
  }

  return (
    <figure className="min-w-0 rounded-lg border border-code-border bg-code-background text-code-foreground">
      <div className="flex items-center justify-between gap-2 rounded-t-[calc(var(--radius)-1px)] border-b border-code-border bg-code-header px-3">
        <figcaption className="text-xs font-semibold text-muted-foreground">{label}</figcaption>
        <Button type="button" variant="ghost" size="sm" className="min-h-11" aria-label={`Copy ${label}`} onClick={copyCode}>
          <HugeiconsIcon icon={Copy01Icon} size={16} aria-hidden="true" /> Copy
        </Button>
      </div>
      <div ref={source}>{children}</div>
      <p role="status" className={message ? "px-3 pb-2 text-xs text-muted-foreground" : "sr-only"}>
        {message}
      </p>
    </figure>
  );
}
