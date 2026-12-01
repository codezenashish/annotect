"use client";

import { Children, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function DocsTabs({ label, labels, children }: { label: string; labels: string[]; children: ReactNode }) {
  const id = useId();
  const panels = Children.toArray(children);
  const tabButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const [active, setActive] = useState(0);

  return (
    <div className="space-y-2">
      <div role="tablist" aria-label={label} className="flex gap-2"
        onKeyDown={(event) => {
          const next = {
            ArrowLeft: (active + labels.length - 1) % labels.length,
            ArrowRight: (active + 1) % labels.length,
            Home: 0,
            End: labels.length - 1,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          setActive(next);
          tabButtons.current[next]?.focus();
        }}>
        {labels.map((tab, index) => (
          <Button
            key={tab}
            ref={(node) => { tabButtons.current[index] = node; }}
            type="button"
            id={`${id}-tab-${index}`}
            role="tab"
            aria-controls={`${id}-panel-${index}`}
            aria-selected={active === index}
            tabIndex={active === index ? 0 : -1}
            variant={active === index ? "secondary" : "ghost"}
            onClick={() => setActive(index)}
          >
            {tab}
          </Button>
        ))}
      </div>
      {panels.map((panel, index) => (
        <div
          key={index}
          id={`${id}-panel-${index}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`}
          hidden={active !== index}
        >
          {panel}
        </div>
      ))}
    </div>
  );
}
