import { useCallback, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ProbeAppearance } from "./pageProbeAppearance.js";

interface ShadowOverlayProps {
  appearance: ProbeAppearance;
  ariaHidden?: boolean;
  styles: string;
  zIndex?: number;
  children: ReactNode;
}

/**
 * Isolates overlay DOM and CSS inside an open ShadowRoot on document.body,
 * falling back to the host container when Shadow DOM is unavailable.
 */
export function ShadowOverlay({ appearance, ariaHidden, styles, zIndex, children }: ShadowOverlayProps) {
  const [portalRoot, setPortalRoot] = useState<ShadowRoot | HTMLDivElement | null>(null);

  const attachHost = useCallback((node: HTMLDivElement | null) => {
    if (!node) {
      setPortalRoot(null);
      return;
    }
    let root: ShadowRoot | HTMLDivElement = node.shadowRoot ?? node;
    if (!node.shadowRoot && typeof node.attachShadow === "function") {
      try {
        root = node.attachShadow({ mode: "open" });
      } catch {
        root = node;
      }
    }
    setPortalRoot(root);
  }, []);

  if (typeof document === "undefined" || !document.body) return null;

  return createPortal(
    <div
      ref={attachHost}
      className="pp-overlay-host"
      data-pageprobe-ui=""
      {...appearance}
      style={zIndex !== undefined ? { zIndex } : undefined}
      aria-hidden={ariaHidden}
      dir="ltr"
    >
      {portalRoot && createPortal(
        <>
          <style>{styles}</style>
          {children}
        </>,
        portalRoot,
      )}
    </div>,
    document.body,
  );
}
