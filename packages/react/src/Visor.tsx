"use client";

import { useState } from "react";
import { createPageProbeBridge, type PageProbeBridge } from "@visor/core";
import { BRIDGE_HOST, DEFAULT_MCP_BRIDGE_PORT } from "@visor/protocol";
import { PageProbe, type PageProbeProps } from "./PageProbe.js";

declare const process: { env: { NODE_ENV?: string } };

export type VisorProps = Omit<PageProbeProps, "enabled" | "bridgeControls"> & {
  endpoint?: string;
};

function isDevelopment() {
  try {
    return process.env.NODE_ENV === "development";
  } catch {
    return false;
  }
}

export function Visor({ endpoint = `http://${BRIDGE_HOST}:${DEFAULT_MCP_BRIDGE_PORT}`, ...props }: VisorProps) {
  if (!isDevelopment()) return <>{props.children}</>;
  if (props.bridge) return <PageProbe {...props} enabled />;

  return <PairableVisor key={endpoint} endpoint={endpoint} {...props} />;
}

function PairableVisor({ endpoint, ...props }: Omit<VisorProps, "endpoint"> & { endpoint: string }) {
  const [bridge, setBridge] = useState<PageProbeBridge>();
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState("");

  async function pair(pairingToken: string) {
    setIsConnecting(true);
    setError("");
    try {
      const nextBridge = createPageProbeBridge({ endpoint, pairingToken });
      await nextBridge.connect();
      setBridge(nextBridge);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not pair Visor.");
    } finally {
      setIsConnecting(false);
    }
  }

  return (
    <PageProbe
      {...props}
      enabled
      bridge={bridge}
      bridgeControls={bridge ? (
        <button className="pp-setting-action-btn" type="button" onClick={() => setBridge(undefined)}>
          Disconnect agent
        </button>
      ) : (
        <form className="pp-setting-stack" onSubmit={(event) => {
          event.preventDefault();
          if (isConnecting) return;
          const form = event.currentTarget;
          const pairingToken = new FormData(form).get("pairingToken");
          form.reset();
          if (typeof pairingToken === "string") void pair(pairingToken.trim());
        }}>
          <label className="pp-setting-copy">
            <span>Agent pairing token</span>
            <input className="pp-setting-input" name="pairingToken" type="password" autoComplete="off" required />
          </label>
          <button className="pp-setting-action-btn" disabled={isConnecting} type="submit">
            {isConnecting ? "Connecting…" : "Connect agent"}
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    />
  );
}
