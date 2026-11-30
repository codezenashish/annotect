import { Cancel01Icon, Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { FeedbackExportFormat } from "@pageprobe/core";
import { designTokens } from "./designTokens.js";
import { overlayHostStyles } from "./outlineStyles.js";
import type { ProbeAppearance } from "./pageProbeAppearance.js";
import { ShadowOverlay } from "./ShadowOverlay.js";

export interface ExportFallbackState {
  readonly content: string;
  readonly format: FeedbackExportFormat;
  readonly reason: string;
  readonly scope: "all" | "single";
  readonly annotationNumber?: number;
}

interface ExportFallbackDialogProps {
  appearance: ProbeAppearance;
  exportData: ExportFallbackState;
  onDownload: () => void;
  onClose: () => void;
}

const fallbackStyles = overlayHostStyles + designTokens + `
.pp-export-backdrop {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: var(--pp-space-4);
  background: color-mix(in srgb, #000 38%, transparent);
  pointer-events: auto;
  font: 400 13px/1.45 var(--pp-font);
  color: var(--pp-text);
}

.pp-export-dialog {
  box-sizing: border-box;
  width: min(520px, 100%);
  max-height: min(560px, calc(100vh - 32px));
  display: flex;
  flex-direction: column;
  gap: var(--pp-space-2);
  padding: var(--pp-space-3);
  border: 1px solid var(--pp-border);
  border-radius: var(--pp-radius-xl);
  background: var(--pp-surface);
  color: var(--pp-text);
  box-shadow: var(--pp-shadow-lg);
}

.pp-export-header {
  display: flex;
  align-items: center;
  gap: var(--pp-space-2);
}

.pp-export-header h2 {
  margin: 0;
  font: 600 15px/1.3 var(--pp-font);
}

.pp-export-badge {
  padding: 2px 7px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-full);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font: 600 11px/1.2 var(--pp-font-mono);
  text-transform: uppercase;
}

.pp-export-dialog button {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: var(--pp-control-size);
  padding-inline: 10px;
  border-radius: var(--pp-radius-md);
  font: 600 12px/1.2 var(--pp-font);
  cursor: pointer !important;
  transition: background-color var(--pp-duration-fast) var(--pp-ease);
}

.pp-export-close {
  margin-inline-start: auto;
  width: var(--pp-control-size);
  padding-inline: 0 !important;
  color: var(--pp-text-secondary);
}

.pp-export-close svg,
.pp-export-download svg {
  width: 15px;
  height: 15px;
  display: block;
}

.pp-export-reason {
  margin: 0;
  color: var(--pp-text-secondary);
  font-size: var(--pp-text-xs);
}

.pp-export-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 180px;
  max-height: 320px;
  padding: var(--pp-space-2);
  border: 1px solid var(--pp-input-border);
  border-radius: var(--pp-radius-md);
  background: var(--pp-input-bg);
  color: var(--pp-text);
  font: 400 12px/1.5 var(--pp-font-mono);
  resize: vertical;
  cursor: text !important;
}

.pp-export-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--pp-space-2);
  padding-top: var(--pp-space-1);
}

.pp-export-secondary {
  border: 1px solid var(--pp-border) !important;
  background: var(--pp-bg);
  color: var(--pp-text);
}

.pp-export-secondary:hover,
.pp-export-close:hover {
  background: var(--pp-surface-hover);
  color: var(--pp-text);
}

.pp-export-primary {
  background: var(--pp-accent);
  color: var(--pp-accent-foreground);
}

.pp-export-primary:hover {
  background: var(--pp-accent-hover);
}

.pp-export-dialog :is(button, textarea):focus-visible {
  outline: 2px solid var(--pp-accent);
  outline-offset: 2px;
}

.pp-export-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .pp-export-dialog button { transition: none; }
}
`;

export function ExportFallbackDialog({
  appearance,
  exportData,
  onDownload,
  onClose,
}: ExportFallbackDialogProps) {
  const titleId = useId();
  const reasonId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [selectionHint, setSelectionHint] = useState("");
  const extension = exportData.format === "json" ? "json" : "md";

  useLayoutEffect(() => {
    const node = dialogRef.current;
    const root = node?.getRootNode();
    const activeElement = () =>
      (typeof ShadowRoot === "function" && root instanceof ShadowRoot ? root.activeElement : null) ??
      document.activeElement;
    const previousFocus = activeElement();
    textareaRef.current?.focus({ preventScroll: true });
    textareaRef.current?.select();
    return () => {
      if (node?.contains(activeElement()) && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <ShadowOverlay appearance={appearance} styles={fallbackStyles}>
      <div
        className="pp-export-backdrop"
        data-pageprobe-ui=""
        {...appearance}
        dir="ltr"
        onClick={(event) => {
          event.stopPropagation();
          if (event.target === event.currentTarget) onClose();
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
      >
        <div
          ref={dialogRef}
          className="pp-export-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={reasonId}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") {
              event.preventDefault();
              onClose();
            }
          }}
        >
          <div className="pp-export-header">
            <h2 id={titleId}>Manual copy fallback</h2>
            <span className="pp-export-badge">{exportData.format}</span>
            <button
              type="button"
              className="pp-export-close"
              aria-label="Close manual copy dialog"
              onClick={onClose}
            >
              <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <p id={reasonId} className="pp-export-reason">
            {exportData.reason} Select the feedback below and press Ctrl+C / Cmd+C, or download it as a file.
          </p>
          <textarea
            ref={textareaRef}
            readOnly
            className="pp-export-textarea"
            aria-label="Exported feedback text"
            value={exportData.content}
            rows={10}
            onFocus={(event) => event.currentTarget.select()}
          />
          <span className="pp-export-sr" role="status">{selectionHint}</span>
          <div className="pp-export-actions">
            <button
              type="button"
              className="pp-export-secondary"
              onClick={() => {
                textareaRef.current?.focus({ preventScroll: true });
                textareaRef.current?.select();
                setSelectionHint("Feedback text selected. Press Control+C or Command+C to copy.");
              }}
            >
              Select all
            </button>
            <button
              type="button"
              className="pp-export-primary pp-export-download"
              onClick={onDownload}
            >
              <HugeiconsIcon icon={Download01Icon} strokeWidth={1.75} aria-hidden="true" />
              <span>Download .{extension}</span>
            </button>
            <button type="button" className="pp-export-secondary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </ShadowOverlay>
  );
}
