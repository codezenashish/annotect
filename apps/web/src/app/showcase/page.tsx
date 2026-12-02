"use client";

import { useState } from "react";
import { dashboardStyles } from "./dashboard-styles";

const tasks = [
  { name: "Review landing page", status: "In progress", statusId: "in-progress" },
  { name: "Polish empty states", status: "To do", statusId: "to-do" },
  { name: "Verify keyboard navigation", status: "Done", statusId: "done" },
];

const completedTaskCount = tasks.filter(({ statusId }) => statusId === "done").length;

export default function ShowcasePage() {
  const [motionPlaying, setMotionPlaying] = useState(false);

  return (
    <main className="sample-dashboard">
      <style>{dashboardStyles}</style>
      <div className="sample-dashboard-content">
        <header className="sample-dashboard-header">
          <h1>Release checklist</h1>
          <span className="sample-dashboard-count">{completedTaskCount} of {tasks.length} complete</span>
        </header>
        <ul className="sample-dashboard-tasks" role="list">
          {tasks.map(({ name, status, statusId }) => (
            <li key={name} className="sample-dashboard-task">
              <span>{name}</span>
              <span className="sample-dashboard-status" data-status={statusId}>{status}</span>
            </li>
          ))}
        </ul>
        <div className="sample-dashboard-activity">
          <div className="sample-dashboard-activity-label">
            <span aria-hidden="true" className="sample-dashboard-indicator" data-playing={motionPlaying} />
            Sample activity
          </div>
          <button
            type="button"
            className="sample-dashboard-animation-button"
            aria-pressed={motionPlaying}
            onClick={() => setMotionPlaying((playing) => !playing)}
          >
            Play sample animation
          </button>
        </div>
        <p className="sample-dashboard-motion-note">Sample animation follows your reduced-motion preference.</p>
      </div>
    </main>
  );
}
