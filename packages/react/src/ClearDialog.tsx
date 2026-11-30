import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import type { AnnotationRecord, AnnotationTargetState } from "@pageprobe/core";
import type { ProbeAppearance } from "./pageProbeAppearance.js";
import { settingsStyles } from "./settingsStyles.js";
import { useToolbarAnchoredDialog } from "./useToolbarAnchoredDialog.js";

interface ClearDialogProps {
  id: string;
  open: boolean;
  annotations: readonly AnnotationRecord[];
  resolutionById?: ReadonlyMap<string, AnnotationTargetState>;
  anchor: RefObject<HTMLDivElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  appearance: ProbeAppearance;
  onConfirm: (ids: readonly string[]) => void;
  onClose: (restoreFocus: boolean) => void;
}

export function resolveClearActionLabel(selectedCount: number, totalCount: number): string {
  if (selectedCount === 0) return "Clear selected";
  if (selectedCount === totalCount) {
    return totalCount === 1 ? "Clear 1 annotation" : `Clear all (${totalCount})`;
  }
  return `Clear selected (${selectedCount})`;
}

function annotationSummaryLabel(annotation: AnnotationRecord): string {
  if (annotation.kind === "area") {
    return annotation.groupName ?? `${annotation.elements.length} ${annotation.elements.length === 1 ? "element" : "elements"}`;
  }
  return annotation.elements[0]?.label ?? "Detached element";
}

export function ClearDialog({
  id,
  open,
  annotations,
  resolutionById,
  anchor,
  trigger,
  appearance,
  onConfirm,
  onClose,
}: ClearDialogProps) {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(annotations.map((annotation) => annotation.id)),
  );
  const panel = useRef<HTMLElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    setSelectedIds(new Set(annotations.map((annotation) => annotation.id)));
  }, [annotations, open]);

  const handleOpen = useCallback(() => {
    if (surface.current) surface.current.scrollTop = 0;
    cancelButton.current?.focus({ preventScroll: true });
  }, []);

  useToolbarAnchoredDialog({
    open,
    panel,
    anchor,
    trigger,
    onClose,
    onOpen: handleOpen,
  });

  const selectedArray = annotations
    .filter((annotation) => selectedIds.has(annotation.id))
    .map((annotation) => annotation.id);
  const selectedCount = selectedArray.length;
  const allSelected = annotations.length > 0 && selectedCount === annotations.length;

  return (
    <section
      ref={panel}
      id={id}
      data-pageprobe-ui
      data-open={open}
      inert={!open}
      {...appearance}
      className="pp-settings-panel pp-clear-dialog"
      dir="ltr"
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={descriptionId}
    >
      <style>{settingsStyles}</style>
      <div ref={surface} className="pp-settings-surface">
        <header className="pp-settings-header">
          <h2 id={`${id}-title`}>Clear annotations</h2>
          <button
            type="button"
            className="pp-settings-close"
            style={{ marginInlineStart: "auto" }}
            aria-label="Cancel clearing annotations"
            onClick={() => onClose(true)}
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>
        <div className="pp-clear-body">
          <p id={descriptionId} className="pp-clear-description">
            Confirm clearing all or uncheck items for selective removal. Undo restores cleared annotations.
          </p>
          <div className="pp-clear-toolbar">
            <span>{selectedCount} of {annotations.length} selected</span>
            <button
              type="button"
              className="pp-clear-toggle-all"
              onClick={() => {
                setSelectedIds(
                  allSelected ? new Set() : new Set(annotations.map((annotation) => annotation.id)),
                );
              }}
            >
              {allSelected ? "Deselect all" : "Select all"}
            </button>
          </div>
          <ul className="pp-clear-list" aria-label="Annotations to clear">
            {annotations.map((annotation) => {
              const checked = selectedIds.has(annotation.id);
              const label = annotationSummaryLabel(annotation);
              const targetState = resolutionById?.get(annotation.id);
              return (
                <li key={annotation.id}>
                  <label className="pp-clear-item">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedIds((current) => {
                          const next = new Set(current);
                          if (next.has(annotation.id)) next.delete(annotation.id);
                          else next.add(annotation.id);
                          return next;
                        });
                      }}
                    />
                    <span className="pp-clear-item-copy">
                      <span className="pp-clear-item-title">
                        <span className="pp-clear-item-number">#{annotation.number}</span>
                        <span className="pp-clear-item-label" title={label}>{label}</span>
                        {targetState && targetState.status !== "resolved" && (
                          <span className="pp-clear-item-badge" data-tone="warning">
                            {targetState.status === "unresolved" ? "Unresolved" : "Partial"}
                          </span>
                        )}
                        {annotation.hidden && <span className="pp-clear-item-badge">Hidden</span>}
                      </span>
                      <span className="pp-clear-item-comment" title={annotation.comment}>
                        {annotation.comment}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="pp-clear-actions">
            <button
              ref={cancelButton}
              type="button"
              className="pp-clear-cancel"
              onClick={() => onClose(true)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="pp-clear-confirm"
              disabled={selectedCount === 0}
              onClick={() => onConfirm(selectedArray)}
            >
              {resolveClearActionLabel(selectedCount, annotations.length)}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
