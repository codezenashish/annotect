"use client";

import { PageProbe } from "@visor/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const tasks = [
  { name: "Review landing page", status: "In progress" },
  { name: "Polish empty states", status: "To do" },
  { name: "Verify keyboard navigation", status: "Done" },
];

export default function ShowcasePage() {
  const [motionPlaying, setMotionPlaying] = useState(false);
  return (
    <main className="h-svh overflow-y-auto bg-background px-4 pt-5 pb-24 sm:px-6">
      <div className="mx-auto max-w-xl">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h1 className="subheading">Release checklist</h1>
          <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs text-secondary-foreground">
            1 of 3 complete
          </span>
        </header>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
          {tasks.map(({ name, status }) => (
            <li key={name} className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-4">
              <span className="text-sm font-medium">{name}</span>
              <span className="rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground">
                {status}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-center justify-between gap-3 motion-reduce:hidden">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-full bg-primary ${motionPlaying ? "motion-safe:animate-pulse" : ""}`}
            />
            Sample activity
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={motionPlaying}
            onClick={() => setMotionPlaying((playing) => !playing)}
          >
            Play sample animation
          </Button>
        </div>
        <p className="mt-4 hidden text-sm text-muted-foreground motion-reduce:block">Sample animation follows your reduced-motion preference.</p>
      </div>
      <PageProbe enabled persistence={false} />
    </main>
  );
}
