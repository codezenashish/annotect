export const dashboardStyles = `
  .sample-dashboard {
    box-sizing: border-box;
    padding: clamp(1rem, 5vw, 2rem) clamp(1rem, 5vw, 2rem);
    color-scheme: dark;
    color: #ededed;
    background: #0c0c0c;
    font: 0.875rem/1.5 system-ui, sans-serif;
  }

  .sample-dashboard-content {
    --showcase-duration: 2.6s;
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

  .sample-dashboard-header h3 {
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

  .sample-dashboard-status-wrap {
    position: relative;
    display: inline-flex;
  }

  .sample-dashboard-task[data-selecting="true"] .sample-dashboard-status {
    animation: sample-dashboard-select var(--showcase-duration) both;
  }

  .sample-dashboard-cursor {
    position: absolute;
    z-index: 1;
    top: 55%;
    left: 55%;
    display: inline-flex;
    color: #dfbaff;
    filter: drop-shadow(0 2px 3px #000);
    pointer-events: none;
    animation: sample-dashboard-pick var(--showcase-duration) ease-in-out both;
  }

  @keyframes sample-dashboard-pick {
    0% { opacity: 0; transform: translate(-4rem, 3rem); }
    16% { opacity: 1; }
    46%, 80% { opacity: 1; transform: translate(0, 0); }
    55% { transform: scale(0.8); }
    100% { opacity: 0; transform: translate(0, 0); }
  }

  @keyframes sample-dashboard-select {
    0%, 50% { box-shadow: 0 0 0 0 transparent; }
    57%, 100% { box-shadow: 0 0 0 2px #dfbaff; }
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
  .sample-dashboard-animation-button[aria-disabled="true"] {
    background: #292929;
  }

  .sample-dashboard-animation-button:focus-visible {
    outline: 2px solid #dfbaff;
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .sample-dashboard-content { --showcase-duration: 1ms; }
    .sample-dashboard-cursor { visibility: hidden; }
  }
`;
