import { lazy, StrictMode, Suspense, useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import type { ElementSnapshot } from "@pageprobe/react";
import "@pageprobe/react/tokens.css";
import "./styles.css";

const DevPageProbe = import.meta.env.DEV ? lazy(() => import("./DevPageProbe.js")) : null;

function DemoPage(): ReactElement {
  const [selectedSnapshot, setSelectedSnapshot] = useState<ElementSnapshot | ElementSnapshot[] | null>(null);

  return (
    <main className="demo-page" data-pageprobe-demo data-theme="light">
      <section className="hero-card">
        <p className="eyebrow">PageProbe integration test</p>
        <h1>Inspect this page in your browser.</h1>
        <p className="description">
          Open the PageProbe toolbar, click an element or drag across a group, and add a comment.
          Select a numbered marker to edit or remove its comment.
        </p>
        <div className="actions">
          <button type="button" className="primary-button">
            Inspectable button
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              void fetch("/demo-failing-request");
            }}
          >
            Trigger failed request
          </button>
        </div>
      </section>

      <section className="status-card" aria-live="polite">
        <h2>Latest capture</h2>
        {selectedSnapshot ? (
          <pre>{JSON.stringify(selectedSnapshot, null, 2)}</pre>
        ) : (
          <p>No element selected yet.</p>
        )}
        {DevPageProbe && (
          <Suspense fallback={null}>
            <DevPageProbe onSnapshot={setSelectedSnapshot} onGroupSnapshot={setSelectedSnapshot} />
          </Suspense>
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DemoPage />
  </StrictMode>,
);
