"use client";

import { MousePointer01Icon, RotateLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { dashboardStyles } from "./web-animation-styles";

export function AnnotectShowcase({ describedBy }: { describedBy: string }) {
  const [demoVersion, setDemoVersion] = useState(0);

  return (
    <>
      <figure aria-describedby={describedBy} className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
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
            Reset dashboard
          </Button>
        </figcaption>
        <SampleDashboard key={demoVersion} />
      </figure>
      <p role="status" className="sr-only">{demoVersion > 0 ? "Dashboard reset." : ""}</p>
    </>
  );
}

const tasks = [
  { name: "Review landing page", status: "In progress", statusId: "in-progress" },
  { name: "Polish empty states", status: "To do", statusId: "to-do" },
  { name: "Verify keyboard navigation", status: "Done", statusId: "done" },
];

const completedTaskCount = tasks.filter(({ statusId }) => statusId === "done").length;

function SampleDashboard() {
  const [demoStage, setDemoStage] = useState<"ready" | "playing" | "complete">("ready");
  const motionPlaying = demoStage === "playing";
  const demoComplete = demoStage === "complete";

  function playDemo() {
    setDemoStage(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "complete" : "playing");
  }

  return (
    <div className="sample-dashboard">
      <style>{dashboardStyles}</style>
      <div className="sample-dashboard-content">
        <header className="sample-dashboard-header">
          <h3>Release checklist</h3>
          <span className="sample-dashboard-count">{completedTaskCount + Number(demoComplete)} of {tasks.length} complete</span>
        </header>
        <ul className="sample-dashboard-tasks" role="list">
          {tasks.map(({ name, status, statusId }, index) => (
            <li key={name} className="sample-dashboard-task" data-selecting={index === 0 && motionPlaying}>
              <span>{name}</span>
              <span className="sample-dashboard-status-wrap">
                <span className="sample-dashboard-status" data-status={index === 0 && demoComplete ? "done" : statusId}>
                  {index === 0 && demoComplete ? "Done" : status}
                </span>
                {index === 0 && motionPlaying && (
                  <span className="sample-dashboard-cursor" aria-hidden="true" onAnimationEnd={() => setDemoStage("complete")}>
                    <HugeiconsIcon icon={MousePointer01Icon} size={24} />
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <div className="sample-dashboard-activity">
          <div className="sample-dashboard-activity-label" role="status">
            <span aria-hidden="true" className="sample-dashboard-indicator" />
            {demoComplete ? "Landing page review marked done" : motionPlaying ? "Selecting status…" : "Sample activity"}
          </div>
          <button
            type="button"
            className="sample-dashboard-animation-button"
            aria-disabled={motionPlaying}
            onClick={() => {
              if (!motionPlaying) playDemo();
            }}
          >
            {demoComplete ? "Replay showcase" : "Play sample animation"}
          </button>
        </div>
      </div>
    </div>
  );
}
