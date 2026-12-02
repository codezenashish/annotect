"use client";

import { RotateLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function AnnotectShowcase({ describedBy }: { describedBy: string }) {
  const [demoVersion, setDemoVersion] = useState(0);

  return (
    <>
      <figure className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
        <figcaption className="flex items-center justify-between gap-2 border-b border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground sm:px-4">
          <span>Sample dashboard</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 text-secondary-foreground sm:min-h-9"
            onClick={() => setDemoVersion((version) => version + 1)}
          >
            <HugeiconsIcon icon={RotateLeft01Icon} size={16} aria-hidden="true" />
            Reset demo
          </Button>
        </figcaption>
        <iframe
          key={demoVersion}
          className="block h-152 w-full"
          title="Annotect interactive demo"
          aria-describedby={describedBy}
          src="/showcase"
          sandbox="allow-scripts allow-downloads allow-forms"
          loading="lazy"
        />
      </figure>
      <p role="status" className="sr-only">{demoVersion > 0 ? "Demo reset." : ""}</p>
    </>
  );
}
