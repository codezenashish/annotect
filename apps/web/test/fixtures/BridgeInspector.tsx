import { useState, type FormEvent } from "react";
import { createAnnotectBridge, AnnotectInspector, type ElementSnapshot, type AnnotectBridge } from "@annotect/react";

export default function BridgeInspector({ onSnapshot, onGroupSnapshot }: {
  onSnapshot: (snapshot: ElementSnapshot) => void;
  onGroupSnapshot: (snapshots: ElementSnapshot[]) => void;
}) {
  const [bridge, setBridge] = useState<AnnotectBridge>();
  const [captureDiagnostics, setCaptureDiagnostics] = useState(false);
  const [isPairing, setIsPairing] = useState(false);
  const [error, setError] = useState("");

  async function pair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const pairingToken = new FormData(form).get("pairingToken");
    form.reset();
    if (typeof pairingToken !== "string") return;
    setError("");
    setIsPairing(true);
    try {
      const nextBridge = createAnnotectBridge({ pairingToken: pairingToken.trim() });
      await nextBridge.connect();
      setBridge(nextBridge);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not pair Annotect.");
    } finally {
      setIsPairing(false);
    }
  }

  return (
    <>
      <div data-annotect-ui>
        {bridge ? (
          <div>
            <p>Bridge paired for this tab.</p>
            <label>
              <input
                type="checkbox"
                checked={captureDiagnostics}
                onChange={(event) => setCaptureDiagnostics(event.target.checked)}
              />
              Send console errors and failed requests
            </label>
            <button type="button" className="secondary-button" onClick={() => {
              setBridge(undefined);
              setCaptureDiagnostics(false);
              setError("");
            }}>Disconnect</button>
          </div>
        ) : (
          <form onSubmit={pair}>
            <label>
              Local bridge pairing token
              <input name="pairingToken" type="password" autoComplete="off" required />
            </label>
            <button type="submit" className="secondary-button" disabled={isPairing}>
              {isPairing ? "Pairing…" : "Pair bridge"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <AnnotectInspector
        enabled
        bridge={bridge}
        diagnostics={{ consoleErrors: captureDiagnostics, fetchFailures: captureDiagnostics }}
        onSnapshot={onSnapshot}
        onGroupSnapshot={onGroupSnapshot}
        onError={(failure) => setError(failure.message)}
      />
    </>
  );
}
