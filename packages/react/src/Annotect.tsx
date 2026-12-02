"use client";

import { useState } from "react";
import { createAnnotectBridge, type AnnotectBridge } from "@annotect/core";
import { BRIDGE_HOST, DEFAULT_MCP_BRIDGE_PORT } from "@annotect/protocol";
import { AnnotectInspector, type AnnotectInspectorProps } from "./AnnotectInspector.js";

declare const process: { env: { NODE_ENV?: string } };

export type AnnotectProps = Omit<AnnotectInspectorProps, "enabled" | "bridgeControls"> & {
  /** Enable the browser-only inspector in a public demo, including production builds. */
  demo?: boolean;
  endpoint?: string;
};

function isDevelopment() {
  try {
    return process.env.NODE_ENV === "development";
  } catch {
    return false;
  }
}

export function Annotect({
  demo = false,
  endpoint = `http://${BRIDGE_HOST}:${DEFAULT_MCP_BRIDGE_PORT}`,
  bridge,
  ...props
}: AnnotectProps) {
  if (demo) return <AnnotectInspector {...props} enabled />;
  if (!isDevelopment()) return <>{props.children}</>;
  if (bridge) return <AnnotectInspector {...props} enabled bridge={bridge} />;

  return <PairableAnnotect key={endpoint} endpoint={endpoint} {...props} />;
}

function PairableAnnotect({ endpoint, ...props }: Omit<AnnotectProps, "demo" | "endpoint" | "bridge"> & { endpoint: string }) {
  const [bridge, setBridge] = useState<AnnotectBridge>();
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState("");

  async function pair(pairingToken: string) {
    setIsConnecting(true);
    setError("");
    try {
      const nextBridge = createAnnotectBridge({ endpoint, pairingToken });
      await nextBridge.connect();
      setBridge(nextBridge);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not pair Annotect.");
    } finally {
      setIsConnecting(false);
    }
  }

  return (
    <AnnotectInspector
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
