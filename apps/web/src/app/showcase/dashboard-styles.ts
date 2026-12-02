// Inline the dashboard styles so the sandboxed frame can render them without a stylesheet request.
export const dashboardStyles = `
  .sample-dashboard {
    position: fixed;
    inset: 0;
    overflow-y: auto;
    box-sizing: border-box;
    padding: clamp(1rem, 5vw, 2rem) clamp(1rem, 5vw, 2rem) 6rem;
    color-scheme: dark;
    color: #ededed;
    background: #0c0c0c;
    font: 0.875rem/1.5 system-ui, sans-serif;
  }

  .sample-dashboard-content {
    max-width: 34rem;
    margin-inline: auto;
  }

  .sample-dashboard-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-block-end: 1rem;
  }

  .sample-dashboard-header h1 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 650;
    letter-spacing: -0.025em;
  }

  .sample-dashboard-count {
    color: #a3a3a3;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
  }

  .sample-dashboard-tasks {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid #292929;
    border-radius: 0.75rem;
    background: #111;
  }

  .sample-dashboard-task {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem 1rem;
    padding: 0.875rem 1rem;
  }

  .sample-dashboard-task + .sample-dashboard-task {
    border-top: 1px solid #292929;
  }

  .sample-dashboard-status {
    border-radius: 0.375rem;
    padding: 0.125rem 0.5rem;
    background: #242424;
    color: #c4c4c4;
    font-size: 0.75rem;
  }

  .sample-dashboard-status[data-status="in-progress"] {
    background: #2a2037;
    color: #dfbaff;
  }

  .sample-dashboard-status[data-status="done"] {
    background: #152c26;
    color: #93e3cd;
  }

  .sample-dashboard-activity {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-top: 1rem;
    color: #a3a3a3;
  }

  .sample-dashboard-activity-label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .sample-dashboard-indicator {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: #93e3cd;
  }

  .sample-dashboard-indicator[data-playing="true"] {
    animation: sample-dashboard-pulse 1.5s ease-in-out infinite alternate;
  }

  @keyframes sample-dashboard-pulse {
    to { opacity: 0.35; }
  }

  .sample-dashboard-animation-button {
    min-height: 2.75rem;
    padding-inline: 0.75rem;
    border: 1px solid #3d3d3d;
    border-radius: 0.5rem;
    background: #1c1c1c;
    color: #ededed;
    font: inherit;
    cursor: pointer;
  }

  .sample-dashboard-animation-button:hover,
  .sample-dashboard-animation-button[aria-pressed="true"] {
    background: #292929;
  }

  .sample-dashboard-animation-button:focus-visible {
    outline: 2px solid #dfbaff;
    outline-offset: 2px;
  }

  .sample-dashboard-motion-note {
    display: none;
    color: #a3a3a3;
  }

  @media (prefers-reduced-motion: reduce) {
    .sample-dashboard-activity { display: none; }
    .sample-dashboard-indicator { animation: none; }
    .sample-dashboard-motion-note { display: block; }
  }
`;
