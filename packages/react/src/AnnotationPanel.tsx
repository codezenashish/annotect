import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import {
  resolveAnnotationTargetState,
  type AnnotationRecord,
  type AnnotationTargetState,
  type LiveElementRegistry,
} from "@pageprobe/core";
import { useGeometryScheduler } from "./geometrySchedulerContext.js";
import type { ProbeAppearance } from "./pageProbeAppearance.js";
import { settingsStyles } from "./settingsStyles.js";
import { useToolbarAnchoredDialog } from "./useToolbarAnchoredDialog.js";

export interface AnnotationPanelStats {
  readonly total: number;
  readonly groupCount: number;
  readonly elementCount: number;
  readonly hiddenCount: number;
  readonly unresolvedCount: number;
  readonly partialCount: number;
}

export function computeAnnotationPanelStats(
  annotations: readonly AnnotationRecord[],
  targetStates: ReadonlyMap<string, AnnotationTargetState>,
): AnnotationPanelStats {
  let groupCount = 0;
  let hiddenCount = 0;
  let unresolvedCount = 0;
  let partialCount = 0;

  for (const annotation of annotations) {
    if (annotation.kind === "area") groupCount += 1;
    if (annotation.hidden) hiddenCount += 1;
    const state = targetStates.get(annotation.id);
    if (state?.status === "unresolved") unresolvedCount += 1;
    else if (state?.status === "partial") partialCount += 1;
  }

  return {
    total: annotations.length,
    groupCount,
    elementCount: annotations.length - groupCount,
    hiddenCount,
    unresolvedCount,
    partialCount,
  };
}

export function formatPanelSummary(stats: AnnotationPanelStats): string {
  if (stats.total === 0) return "No saved annotations yet.";
  const parts = [stats.total === 1 ? "1 annotation" : `${stats.total} annotations`];
  if (stats.groupCount > 0) parts.push(`${stats.groupCount} ${stats.groupCount === 1 ? "group" : "groups"}`);
  if (stats.hiddenCount > 0) parts.push(`${stats.hiddenCount} hidden`);
  if (stats.unresolvedCount > 0) parts.push(`${stats.unresolvedCount} unresolved`);
  return parts.join(" · ");
}

function annotationTitle(annotation: AnnotationRecord): string {
  if (annotation.kind === "area") {
    return annotation.groupName ?? `${annotation.elements.length} ${annotation.elements.length === 1 ? "element" : "elements"}`;
  }
  return annotation.elements[0]?.label ?? "Detached element";
}

interface AnnotationPanelProps {
  id: string;
  open: boolean;
  annotations: readonly AnnotationRecord[];
  liveElements?: Pick<LiveElementRegistry, "resolve" | "pruneDisconnected">;
  highlightedAnnotationId?: string | null;
  canUndo?: boolean;
  anchor: RefObject<HTMLDivElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  appearance: ProbeAppearance;
  onJump: (annotation: AnnotationRecord) => void;
  onEdit: (annotation: AnnotationRecord) => void;
  onDelete: (id: string) => void;
  onBulkDelete: (ids: readonly string[]) => void;
  onUndo?: () => void;
  onClose: (restoreFocus: boolean) => void;
}

export function AnnotationPanel({
  id,
  open,
  annotations,
  liveElements,
  highlightedAnnotationId,
  canUndo = false,
  anchor,
  trigger,
  appearance,
  onJump,
  onEdit,
  onDelete,
  onBulkDelete,
  onUndo,
  onClose,
}: AnnotationPanelProps) {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(() => new Set());
  const [resolutionTick, setResolutionTick] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pendingFocusAfterDelete = useRef(false);
  const summaryId = useId();
  const scheduler = useGeometryScheduler();

  useEffect(() => {
    setSelectedIds((current) => {
      if (current.size === 0) return current;
      const validIds = new Set(annotations.map((annotation) => annotation.id));
      let changed = false;
      const next = new Set<string>();
      for (const existingId of current) {
        if (validIds.has(existingId)) next.add(existingId);
        else changed = true;
      }
      return changed ? next : current;
    });
  }, [annotations]);

  useEffect(() => {
    if (!open || !liveElements) return;
    liveElements.pruneDisconnected();
    setResolutionTick((tick) => tick + 1);
    const subscription = scheduler.subscribe(() => {
      if (liveElements.pruneDisconnected() > 0) {
        setResolutionTick((tick) => tick + 1);
      }
    });
    return () => subscription.dispose();
  }, [liveElements, open, scheduler]);

  useEffect(() => {
    if (!pendingFocusAfterDelete.current) return;
    pendingFocusAfterDelete.current = false;
    if (annotations.length > 0) return;
    if (canUndo && !undoButton.current?.disabled) {
      undoButton.current?.focus({ preventScroll: true });
    } else {
      closeButton.current?.focus({ preventScroll: true });
    }
  }, [annotations.length, canUndo]);

  const handleOpen = useCallback(() => {
    if (surface.current) surface.current.scrollTop = 0;
    const firstInteractive = listRef.current?.querySelector<HTMLElement>("input, button");
    (firstInteractive ?? closeButton.current)?.focus({ preventScroll: true });
  }, []);

  useToolbarAnchoredDialog({
    open,
    panel,
    anchor,
    trigger,
    onClose,
    onOpen: handleOpen,
  });

  const targetStates = useMemo(() => {
    void resolutionTick;
    const map = new Map<string, AnnotationTargetState>();
    const resolver = liveElements ?? { resolve: () => null };
    for (const annotation of annotations) {
      map.set(annotation.id, resolveAnnotationTargetState(annotation, resolver));
    }
    return map;
  }, [annotations, liveElements, resolutionTick]);

  const stats = useMemo(() => computeAnnotationPanelStats(annotations, targetStates), [annotations, targetStates]);
  const selectedArray = annotations
    .filter((annotation) => selectedIds.has(annotation.id))
    .map((annotation) => annotation.id);
  const selectedCount = selectedArray.length;
  const allSelected = annotations.length > 0 && selectedCount === annotations.length;

  function handleListKeyDown(event: ReactKeyboardEvent<HTMLUListElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLLIElement>("[data-annotation-row]") ?? []);
    if (rows.length === 0) return;

    const currentRow = event.target instanceof Element ? event.target.closest<HTMLLIElement>("[data-annotation-row]") : null;
    if (!currentRow) return;
    const currentIndex = rows.indexOf(currentRow);
    if (currentIndex < 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") nextIndex = Math.min(rows.length - 1, currentIndex + 1);
    else if (event.key === "ArrowUp") nextIndex = Math.max(0, currentIndex - 1);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = rows.length - 1;
    if (nextIndex === null || nextIndex === currentIndex) return;

    event.preventDefault();
    event.stopPropagation();
    const targetControl = rows[nextIndex].querySelector<HTMLElement>('input[type="checkbox"], button');
    targetControl?.focus({ preventScroll: true });
  }

  return (
    <section
      ref={panel}
      id={id}
      data-pageprobe-ui
      data-open={open}
      inert={!open}
      {...appearance}
      className="pp-settings-panel pp-panel-dialog"
      dir="ltr"
      role="dialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={summaryId}
    >
      <style>{settingsStyles}</style>
      <div ref={surface} className="pp-settings-surface">
        <header className="pp-settings-header">
          <h2 id={`${id}-title`}>Annotations</h2>
          <span className="pp-version">{stats.total}</span>
          <button
            ref={closeButton}
            type="button"
            className="pp-settings-close"
            style={{ marginInlineStart: "auto" }}
            aria-label="Close annotations panel"
            onClick={() => onClose(true)}
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>
        <div className="pp-panel-body">
          <p id={summaryId} className="pp-panel-summary" role="status">
            {formatPanelSummary(stats)}
          </p>
          {(annotations.length > 0 || canUndo) && (
            <div className="pp-panel-bulk-bar">
              <span className="pp-panel-bulk-count">{selectedCount} selected</span>
              {annotations.length > 0 && (
                <>
                  <button
                    type="button"
                    className="pp-panel-btn"
                    onClick={() => {
                      setSelectedIds(
                        allSelected ? new Set() : new Set(annotations.map((annotation) => annotation.id)),
                      );
                    }}
                  >
                    {allSelected ? "Deselect all" : "Select all"}
                  </button>
                  <button
                    type="button"
                    className="pp-panel-bulk-delete"
                    disabled={selectedCount === 0}
                    onClick={() => {
                      pendingFocusAfterDelete.current = true;
                      onBulkDelete(selectedArray);
                      setSelectedIds(new Set());
                    }}
                  >
                    Delete selected ({selectedCount})
                  </button>
                </>
              )}
              {onUndo && (
                <button
                  ref={undoButton}
                  type="button"
                  className="pp-panel-btn"
                  disabled={!canUndo}
                  onClick={onUndo}
                >
                  Undo
                </button>
              )}
            </div>
          )}
          {annotations.length === 0 ? (
            <p className="pp-panel-empty">
              No annotations yet. Turn on Inspect to click an element or drag across a group.
            </p>
          ) : (
            <ul
              ref={listRef}
              className="pp-panel-list"
              aria-label="Saved annotations"
              onKeyDown={handleListKeyDown}
            >
              {annotations.map((annotation) => {
                const targetState = targetStates.get(annotation.id) ?? {
                  status: "unresolved" as const,
                  resolvedElements: [],
                  resolvedCount: 0,
                  totalCount: annotation.elements.length,
                  missingIndices: annotation.elements.map((_, index) => index),
                };
                const checked = selectedIds.has(annotation.id);
                const title = annotationTitle(annotation);
                const isGroup = annotation.kind === "area";
                const membersOpen = expandedGroups.has(annotation.id);
                const missingSet = new Set(targetState.missingIndices);
                const highlighted = highlightedAnnotationId === annotation.id;

                return (
                  <li
                    key={annotation.id}
                    className="pp-panel-item"
                    data-annotation-row=""
                    data-status={targetState.status}
                    data-selected={checked || highlighted || undefined}
                  >
                    <div className="pp-panel-item-top">
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Select annotation #${annotation.number}`}
                        onChange={() => {
                          setSelectedIds((current) => {
                            const next = new Set(current);
                            if (next.has(annotation.id)) next.delete(annotation.id);
                            else next.add(annotation.id);
                            return next;
                          });
                        }}
                      />
                      <div className="pp-panel-item-meta">
                        <div className="pp-panel-item-heading">
                          <span className="pp-clear-item-number">#{annotation.number}</span>
                          <span className="pp-panel-item-label" title={title}>{title}</span>
                          {isGroup && (
                            <span className="pp-panel-badge" data-tone="accent">
                              Group · {annotation.elements.length}
                            </span>
                          )}
                          {annotation.priority && (
                            <span className="pp-panel-badge">{annotation.priority}</span>
                          )}
                          {annotation.hidden && (
                            <span className="pp-panel-badge">Hidden</span>
                          )}
                          {targetState.status === "unresolved" && (
                            <span className="pp-panel-badge" data-tone="warning">Target missing</span>
                          )}
                          {targetState.status === "partial" && (
                            <span className="pp-panel-badge" data-tone="warning">
                              {targetState.resolvedCount}/{targetState.totalCount} targets
                            </span>
                          )}
                        </div>
                        <p className="pp-panel-item-comment">{annotation.comment}</p>
                      </div>
                    </div>
                    {isGroup && annotation.elements.length > 0 && (
                      <>
                        <button
                          type="button"
                          className="pp-panel-members-toggle"
                          aria-expanded={membersOpen}
                          onClick={() => {
                            setExpandedGroups((current) => {
                              const next = new Set(current);
                              if (next.has(annotation.id)) next.delete(annotation.id);
                              else next.add(annotation.id);
                              return next;
                            });
                          }}
                        >
                          {membersOpen ? "Hide members" : `Show members (${annotation.elements.length})`}
                        </button>
                        {membersOpen && (
                          <ul className="pp-panel-members" aria-label={`Members of annotation #${annotation.number}`}>
                            {annotation.elements.map((member, index) => (
                              <li key={`${member.refKey}-${index}`}>
                                <span title={member.label}>{member.label}</span>
                                {missingSet.has(index) && (
                                  <span className="pp-panel-badge" data-tone="warning">Missing</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                    <div className="pp-panel-item-actions">
                      <button
                        type="button"
                        className="pp-panel-btn"
                        disabled={targetState.status === "unresolved"}
                        title={targetState.status === "unresolved" ? "Target element is no longer in the DOM" : "Scroll to element"}
                        aria-label={`Jump to annotation #${annotation.number}`}
                        onClick={() => onJump(annotation)}
                      >
                        Jump
                      </button>
                      <button
                        type="button"
                        className="pp-panel-btn"
                        aria-label={`Edit annotation #${annotation.number}`}
                        onClick={() => onEdit(annotation)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="pp-panel-btn pp-panel-item-delete"
                        aria-label={`Delete annotation #${annotation.number}`}
                        onClick={() => {
                          pendingFocusAfterDelete.current = true;
                          onDelete(annotation.id);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
