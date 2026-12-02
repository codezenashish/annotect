import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import { AnnotationPopover } from "./AnnotationPopover.js";
import { InspectionOutline } from "./InspectionOutline.js";
import {
  captureElementHierarchy,
  describeElement,
  readElementDetails,
  resolveAnnotationTargetState,
  scrollClip,
  visibleBounds,
  type AnnotationElementReference,
  type AnnotationKind,
  type AnnotationRecord,
  type AnnotationTargetState,
  type ComponentHierarchyAdapter,
  type DomHierarchyNode,
  type LiveElementRegistry,
} from "@annotect/core";
import type { AnnotationPriority } from "./annotationTypes.js";
import type { InspectionSelection } from "./inspectionSelection.js";
import { annotationStyles } from "./annotationStyles.js";
import { designTokens } from "./designTokens.js";
import { useGeometryScheduler } from "./geometrySchedulerContext.js";
import { outlineStyles, overlayHostStyles } from "./outlineStyles.js";
import type { ContextDetailLevel, ProbeAppearance } from "./annotectAppearance.js";
import { ShadowOverlay } from "./ShadowOverlay.js";

const isolatedAnnotationStyles = overlayHostStyles + designTokens + outlineStyles + annotationStyles;

export interface AnnotationDraft {
  selection?: InspectionSelection;
  annotationId?: string;
  session: number;
  initialComment?: string;
  keepHierarchyOpen?: boolean;
}

export interface MarkerPlacementMetrics {
  viewportWidth: number;
  viewportHeight: number;
  markerSize: number;
  markerGap: number;
}

export function placeMarkers(
  annotations: readonly Pick<AnnotationRecord, "id">[],
  positions: ReadonlyMap<string, DOMRectReadOnly>,
  { viewportWidth, viewportHeight, markerSize, markerGap }: MarkerPlacementMetrics,
) {
  const markerStep = markerSize + markerGap;
  const markers = new Map<string, DOMRectReadOnly>();
  const move = (bounds: DOMRectReadOnly, x: number, y: number) => new DOMRectReadOnly(
    Math.max(0, Math.min(bounds.left - markerGap + x, Math.max(0, viewportWidth - markerSize))),
    Math.max(0, Math.min(bounds.top - markerGap * 2 + y, Math.max(0, viewportHeight - markerSize))),
    markerSize,
    markerSize,
  );
  const fits = (candidate: DOMRectReadOnly) => {
    for (const other of markers.values()) {
      if (Math.abs(candidate.x - other.x) < markerStep &&
          Math.abs(candidate.y - other.y) < markerStep) return false;
    }
    return true;
  };

  for (const { id } of annotations) {
    const bounds = positions.get(id);
    if (!bounds?.width || !bounds.height) continue;
    const nearest = move(bounds, 0, 0);
    let position = nearest;
    // Separate markers for nested targets or elements with the same corner.
    for (let distance = markerStep; !fits(position) && distance <= markerStep * 6; distance += markerStep) {
      position = [
        move(bounds, distance, 0), move(bounds, -distance, 0),
        move(bounds, 0, distance), move(bounds, 0, -distance),
      ].find(fits) ?? nearest;
    }
    markers.set(id, position);
  }
  return markers;
}

export function selectVisibleAnnotations<T extends Pick<AnnotationRecord, "hidden">>(
  annotations: readonly T[],
  outlinesVisible = true,
): readonly T[] {
  if (!outlinesVisible) return [];
  return annotations.filter((annotation) => !annotation.hidden);
}

interface AnnotationLayerProps {
  appearance: ProbeAppearance;
  annotations: readonly AnnotationRecord[];
  outlinesVisible?: boolean;
  contextDetail?: ContextDetailLevel;
  liveElements: LiveElementRegistry;
  componentAdapter?: ComponentHierarchyAdapter;
  draft: AnnotationDraft | null;
  highlightedAnnotationId?: string | null;
  marquee: DOMRectReadOnly | null;
  copyingAnnotation?: { readonly id: string; readonly status: "copying" | "copied" } | null;
  onEdit: (annotation: AnnotationRecord) => void;
  onCopyAnnotation?: (id: string) => void;
  onToggleHidden?: (id: string, hidden: boolean) => void;
  onSelectHierarchyNode?: (
    node: Pick<DomHierarchyNode, "refKey" | "locator">,
    currentComment: string,
    hierarchyExpanded: boolean,
  ) => void;
  onDetachedTargets?: () => void;
  onSave: (comment: string, groupName?: string, priority?: AnnotationPriority) => void;
  onCancel: () => void;
  onRemove: (id: string) => void;
}

function readGeometry(target: Element) {
  const bounds = target.getBoundingClientRect();
  const css = getComputedStyle(target);
  const clip = scrollClip(target, css.position);
  return { bounds, clip, visible: visibleBounds(bounds, clip), radius: css.borderRadius };
}

type TargetGeometry = ReturnType<typeof readGeometry>;

interface AnnotationGeometryState {
  positions: Map<Element, TargetGeometry>;
  viewportWidth: number;
  viewportHeight: number;
  markerSize: number;
  markerGap: number;
}

function rectEqual(a: DOMRectReadOnly, b: DOMRectReadOnly) {
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

function clipEqual(
  a: { top: number; right: number; bottom: number; left: number },
  b: { top: number; right: number; bottom: number; left: number },
) {
  return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;
}

function geometryEqual(prev: AnnotationGeometryState, next: AnnotationGeometryState) {
  if (
    prev.viewportWidth !== next.viewportWidth ||
    prev.viewportHeight !== next.viewportHeight ||
    prev.markerSize !== next.markerSize ||
    prev.markerGap !== next.markerGap ||
    prev.positions.size !== next.positions.size
  ) {
    return false;
  }
  for (const [target, nextEntry] of next.positions) {
    const prevEntry = prev.positions.get(target);
    if (
      !prevEntry ||
      prevEntry.radius !== nextEntry.radius ||
      !rectEqual(prevEntry.bounds, nextEntry.bounds) ||
      !clipEqual(prevEntry.clip, nextEntry.clip)
    ) {
      return false;
    }
  }
  return true;
}

function useAnnotationGeometry(
  targets: ReadonlySet<Element>,
  layerNode: HTMLDivElement | null,
  onDetachedTargets: () => void,
) {
  const scheduler = useGeometryScheduler();
  const [geometry, setGeometry] = useState<AnnotationGeometryState>(() => ({
    positions: new Map(),
    viewportWidth: 0,
    viewportHeight: 0,
    markerSize: 0,
    markerGap: 0,
  }));

  useLayoutEffect(() => {
    if (!layerNode || targets.size === 0) return;
    const style = getComputedStyle(layerNode);
    const markerSize = (parseFloat(style.getPropertyValue("--pp-space-3")) || 12) * 2;
    const markerGap = parseFloat(style.getPropertyValue("--pp-space-1")) || 4;
    const update = () => {
      const next = new Map<Element, TargetGeometry>();
      let hasDetached = false;
      for (const target of targets) {
        if (target.isConnected) next.set(target, readGeometry(target));
        else hasDetached = true;
      }
      if (hasDetached) onDetachedTargets();
      const { clientWidth, clientHeight } = document.documentElement;
      const nextState: AnnotationGeometryState = {
        positions: next,
        viewportWidth: clientWidth,
        viewportHeight: clientHeight,
        markerSize,
        markerGap,
      };
      setGeometry((prev) => (geometryEqual(prev, nextState) ? prev : nextState));
    };

    const subscription = scheduler.subscribe(update, targets);
    update();
    return () => subscription.dispose();
  }, [layerNode, onDetachedTargets, scheduler, targets]);

  return geometry;
}

function targetsGeometry(targets: readonly Element[], positions: ReadonlyMap<Element, TargetGeometry>) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const target of targets) {
    const rect = positions.get(target)?.visible;
    if (!rect?.width || !rect.height) continue;
    left = Math.min(left, rect.left);
    top = Math.min(top, rect.top);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  }
  return right > left && bottom > top ? new DOMRectReadOnly(left, top, right - left, bottom - top) : undefined;
}

function savedSnapshotDimensions(elements: readonly AnnotationElementReference[]) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const { snapshot } of elements) {
    const rect = snapshot?.boundingRect;
    if (!rect?.width || !rect.height) continue;
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  return right > left && bottom > top ? { width: right - left, height: bottom - top } : undefined;
}

function SelectionOutline({ kind, targets, positions, selected, saved }: {
  kind: AnnotationKind;
  targets: readonly Element[];
  positions: ReadonlyMap<Element, TargetGeometry>;
  selected: boolean;
  saved?: boolean;
}) {
  if (kind === "area") {
    const bounds = targetsGeometry(targets, positions);
    return bounds && <AreaOutline bounds={bounds} selected={selected} saved={saved} />;
  }
  const [target] = targets;
  if (!target) return null;
  const position = positions.get(target);
  return position && <InspectionOutline
    bounds={position.bounds} clip={position.clip} radius={position.radius} selected={selected} saved={saved}
  />;
}

function AreaOutline({ bounds, selected, preview, saved }: {
  bounds: DOMRectReadOnly;
  selected?: boolean;
  preview?: boolean;
  saved?: boolean;
}) {
  const { left, top, width, height } = bounds;
  return <div
    className="pp-annotation-area"
    data-selected={selected || undefined}
    data-saved={saved || undefined}
    data-preview={preview || undefined}
    aria-hidden="true"
    style={{ left, top, width, height }}
  />;
}

function annotationLabel(
  kind: AnnotationKind,
  elements: readonly Pick<AnnotationElementReference, "label">[],
  groupName?: string,
) {
  return kind === "area"
    ? groupName ?? `${elements.length} ${elements.length === 1 ? "element" : "elements"}`
    : elements[0]?.label ?? "Detached element";
}

function selectionLabel(selection: InspectionSelection) {
  return selection.kind === "area"
    ? `${selection.targets.length} ${selection.targets.length === 1 ? "element" : "elements"}`
    : describeElement(selection.targets[0]);
}

export function AnnotationLayer({
  appearance, annotations, outlinesVisible = true, contextDetail = "standard", liveElements, componentAdapter,
  draft, highlightedAnnotationId, marquee, copyingAnnotation, onEdit, onCopyAnnotation, onToggleHidden,
  onSelectHierarchyNode, onDetachedTargets, onSave, onCancel, onRemove,
}: AnnotationLayerProps) {
  const reduceMotion = useReducedMotion();
  const [layerNode, setLayerNode] = useState<HTMLDivElement | null>(null);
  const [detachedRevision, setDetachedRevision] = useState(0);
  const handleDetachedTargets = useCallback(() => {
    liveElements.pruneDisconnected();
    setDetachedRevision((revision) => revision + 1);
    onDetachedTargets?.();
  }, [liveElements, onDetachedTargets]);

  const editing = draft?.annotationId !== undefined
    ? annotations.find(({ id }) => id === draft.annotationId)
    : undefined;

  const visibleAnnotations = useMemo(
    () => selectVisibleAnnotations(annotations, outlinesVisible),
    [annotations, outlinesVisible],
  );

  const resolvedStateByAnnotation = useMemo(() => {
    const map = new Map<string, AnnotationTargetState>();
    for (const annotation of visibleAnnotations) {
      map.set(annotation.id, resolveAnnotationTargetState(annotation, liveElements));
    }
    if (editing && !map.has(editing.id)) {
      map.set(editing.id, resolveAnnotationTargetState(editing, liveElements));
    }
    return map;
  }, [visibleAnnotations, editing, liveElements, detachedRevision]);

  const targets = useMemo(() => {
    const set = new Set<Element>();
    for (const targetState of resolvedStateByAnnotation.values()) {
      for (const element of targetState.resolvedElements) set.add(element);
    }
    for (const target of draft?.selection?.targets ?? []) {
      if (target.isConnected) set.add(target);
    }
    return set;
  }, [resolvedStateByAnnotation, draft]);

  const geometry = useAnnotationGeometry(targets, layerNode, handleDetachedTargets);
  const { positions } = geometry;
  const markers = useMemo(() => {
    const bounds = new Map<string, DOMRectReadOnly>();
    for (const annotation of visibleAnnotations) {
      const resolvedTargets = resolvedStateByAnnotation.get(annotation.id)?.resolvedElements ?? [];
      const position = targetsGeometry(resolvedTargets, positions);
      if (position) bounds.set(annotation.id, position);
    }
    return placeMarkers(visibleAnnotations, bounds, geometry);
  }, [visibleAnnotations, geometry, positions, resolvedStateByAnnotation]);

  const editingState = editing ? resolvedStateByAnnotation.get(editing.id) : undefined;
  const draftKind = editing ? editing.kind : draft?.selection?.kind;
  const draftTargets = editing
    ? (editingState?.resolvedElements ?? [])
    : (draft?.selection?.targets ?? []);
  const draftBounds = draftKind ? targetsGeometry(draftTargets, positions) : undefined;
  const anchor = (editing && markers.get(editing.id)) || draftBounds;
  const savedElementBounds = editing ? savedSnapshotDimensions(editing.elements) : undefined;
  const elementDetails = useMemo(() => {
    if (!draft || draftKind !== "element") return undefined;
    const liveTarget = draftTargets[0];
    return (editing ? editing.elements[0]?.snapshot : undefined) ??
      (liveTarget?.isConnected ? readElementDetails(liveTarget) : undefined);
  }, [draft, draftKind, draftTargets, editing]);
  const hierarchy = useMemo(() => {
    if (!draft || draftKind !== "element") return undefined;
    const liveTarget = draftTargets[0];
    if (!liveTarget?.isConnected) return undefined;
    return captureElementHierarchy(liveTarget, { liveElements, adapter: componentAdapter });
  }, [componentAdapter, draft, draftKind, draftTargets, liveElements]);

  const draftLabel = editing
    ? annotationLabel(editing.kind, editing.elements, editing.groupName)
    : draft?.selection
      ? selectionLabel(draft.selection)
      : "";
  const draftMembers = draftKind === "area"
    ? (editing ? editing.elements.map(({ label }) => label) : draftTargets.map(describeElement))
    : undefined;

  return (
    <ShadowOverlay appearance={appearance} styles={isolatedAnnotationStyles}>
      <div ref={setLayerNode} className="pp-annotation-layer" data-annotect-ui="" {...appearance} dir="ltr">
        <div className="pp-hover-inspector pp-annotation-outlines" data-annotect-ui="" aria-hidden="true">
          {visibleAnnotations.map((annotation) => (
            <SelectionOutline
              key={annotation.id}
              saved
              kind={annotation.kind}
              targets={resolvedStateByAnnotation.get(annotation.id)?.resolvedElements ?? []}
              positions={positions}
              selected={draft?.annotationId === annotation.id || highlightedAnnotationId === annotation.id}
            />
          ))}
          {draft?.selection && !editing && (
            <SelectionOutline
              kind={draft.selection.kind}
              targets={draft.selection.targets}
              positions={positions}
              selected
            />
          )}
          {marquee && <AreaOutline bounds={marquee} selected preview />}
        </div>
        {visibleAnnotations.map((annotation) => {
          const { id, number, comment, kind, elements, groupName, priority } = annotation;
          const position = markers.get(id);
          const selected = draft?.annotationId === id || highlightedAnnotationId === id;
          if (!position) return null;
          return (
            <motion.button
              key={id}
              type="button"
              className="pp-annotation-marker"
              initial={reduceMotion ? false : { opacity: 0.8 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.12 }}
              style={{ left: position.left, top: position.top }}
              data-selected={selected || undefined}
              aria-label={`Edit annotation ${number}${priority ? ` (${priority} priority)` : ""} on ${annotationLabel(kind, elements, groupName)}`}
              aria-haspopup="dialog"
              aria-expanded={selected}
              title={priority ? `[${priority}] ${comment}` : comment}
              onClick={(event) => {
                event.stopPropagation();
                onEdit(annotation);
              }}
            >
              {number}
            </motion.button>
          );
        })}
        <AnimatePresence mode="wait" propagate>
          {draft && (
            <AnnotationPopover
              key={draft.session}
              anchor={anchor}
              label={draftLabel}
              element={elementDetails}
              members={draftMembers}
              number={editing ? editing.number : undefined}
              dimensions={draftBounds ?? savedElementBounds}
              hierarchy={hierarchy}
              defaultHierarchyExpanded={Boolean(draft.keepHierarchyOpen)}
              contextDetail={contextDetail}
              resolutionStatus={editingState?.status ?? "resolved"}
              resolvedTargetCount={editingState?.resolvedCount}
              totalTargetCount={editingState?.totalCount}
              initialComment={editing ? editing.comment : (draft.initialComment ?? "")}
              initialGroupName={editing ? editing.groupName : undefined}
              initialPriority={editing ? editing.priority : undefined}
              isHidden={editing ? Boolean(editing.hidden) : false}
              screenshot={editing ? editing.screenshot : undefined}
              copyStatus={editing && copyingAnnotation?.id === editing.id ? copyingAnnotation.status : "idle"}
              onCopy={editing && onCopyAnnotation ? () => onCopyAnnotation(editing.id) : undefined}
              onToggleHidden={editing && onToggleHidden ? () => onToggleHidden(editing.id, !editing.hidden) : undefined}
              onSelectHierarchyNode={onSelectHierarchyNode}
              onSave={onSave}
              onCancel={onCancel}
              onRemove={editing ? () => onRemove(editing.id) : undefined}
            />
          )}
        </AnimatePresence>
      </div>
    </ShadowOverlay>
  );
}
