import React, { StrictMode, useState, type ReactElement } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import type { ElementSnapshot } from "@annotect/react";
import "@annotect/react/tokens.css";
import "./harness.css";
import { AnnotectInspector } from "@annotect/react";
import BridgeInspector from "./BridgeInspector.js";

export { React, createRoot, hydrateRoot, AnnotectInspector, BridgeInspector };

function DemoPage(): ReactElement {
  const [selectedSnapshot, setSelectedSnapshot] = useState<ElementSnapshot | ElementSnapshot[] | null>(null);

  return (
    <main className="demo-page" data-annotect-demo data-theme="light">
      <section className="hero-card">
        <p className="eyebrow">Annotect integration test</p>
        <h1>Inspect this page in your browser.</h1>
        <p className="description">
          Open the Annotect toolbar, click an element or drag across a group, and add a comment.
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
              void fetch("/__annotect-test/failing-request");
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
        <BridgeInspector onSnapshot={setSelectedSnapshot} onGroupSnapshot={setSelectedSnapshot} />
      </section>
    </main>
  );
}

const host = document.getElementById("integration-test-root");
if (host) createRoot(host).render(
  <StrictMode>
    <DemoPage />
  </StrictMode>,
);
