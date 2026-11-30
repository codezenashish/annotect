import type { AnnotationPriority } from "./annotationTypes.js";

export interface PopoverRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface PopoverViewport {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const DEFAULT_POPOVER_GAP = 8;

export function resolvePopoverGap(rawValue: string): number {
  const parsed = parseFloat(rawValue);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_POPOVER_GAP;
}

/** Clamps a popover coordinate within `[start + gap, start + extent - size - gap]`. */
export function clampPopoverCoordinate(
  value: number,
  start: number,
  extent: number,
  size: number,
  gap: number,
): number {
  return Math.max(start + gap, Math.min(value, start + extent - size - gap));
}

export function computePopoverHorizontalLayout({
  anchor,
  popoverWidth,
  viewport,
  toolbarBounds,
  gap,
}: {
  anchor?: Pick<PopoverRect, "left">;
  popoverWidth: number;
  viewport: PopoverViewport;
  toolbarBounds?: Pick<PopoverRect, "left" | "right" | "top">;
  gap: number;
}) {
  const maxWidth = Math.max(0, viewport.width - gap * 2);
  const left = clampPopoverCoordinate(
    anchor?.left ?? viewport.left + (viewport.width - popoverWidth) / 2,
    viewport.left,
    viewport.width,
    popoverWidth,
    gap,
  );
  let availableHeight = viewport.height;
  if (
    toolbarBounds &&
    left < toolbarBounds.right &&
    left + popoverWidth > toolbarBounds.left &&
    toolbarBounds.top - viewport.top >= 140
  ) {
    availableHeight = Math.min(availableHeight, toolbarBounds.top - viewport.top);
  }
  const maxHeight = Math.max(0, availableHeight - gap * 2);
  return { left, maxWidth, availableHeight, maxHeight };
}

export function computePopoverTop({
  anchor,
  popoverHeight,
  viewportTop,
  availableHeight,
  gap,
}: {
  anchor?: Pick<PopoverRect, "top" | "bottom">;
  popoverHeight: number;
  viewportTop: number;
  availableHeight: number;
  gap: number;
}): number {
  const below = viewportTop + availableHeight - (anchor?.bottom ?? viewportTop);
  const above = (anchor?.top ?? viewportTop) - viewportTop;
  const preferredTop = anchor
    ? below < popoverHeight + gap && above > below
      ? anchor.top - popoverHeight - gap
      : anchor.bottom + gap
    : viewportTop + (availableHeight - popoverHeight) / 2;
  return clampPopoverCoordinate(preferredTop, viewportTop, availableHeight, popoverHeight, gap);
}

export type FeedbackValidationResult =
  | { valid: true; comment: string; groupName?: string; priority?: AnnotationPriority }
  | { valid: false; error: string };

export function validateFeedbackInput(
  comment: string,
  groupName?: string,
  priority?: AnnotationPriority,
): FeedbackValidationResult {
  const trimmedComment = comment.trim();
  if (!trimmedComment) {
    return { valid: false, error: "Enter feedback before saving." };
  }
  const trimmedGroup = groupName?.trim();
  return {
    valid: true,
    comment: trimmedComment,
    groupName: trimmedGroup || undefined,
    priority,
  };
}
