import { useEffect, useRef, useState } from "react";
import { inspectionTargetAtPoint, inspectionTargetFromEvent, readAreaSelection, selectionBounds, type RelativeSelectionRect } from "@pageprobe/core";

export type InspectionSelection =
  | { kind: "element"; targets: [Element] }
  | { kind: "area"; targets: Element[]; relativeRects: RelativeSelectionRect[] };

const dragThreshold = 6;

export function attachInspectionSelection(
  onSelect: (selection: InspectionSelection) => void,
  onMarqueeChange: (marquee: DOMRectReadOnly | null) => void,
) {
  let start: PointerEvent | null = null;
  let captureTarget: Element | null = null;
  let dragging = false;
  let consumeClick = false;
  let cancelledPointer: number | null = null;
  let frame = 0;
  let nextBounds: DOMRectReadOnly | null = null;

  function clearGesture() {
    const pointerId = start?.pointerId;
    start = null;
    if (pointerId !== undefined && captureTarget?.hasPointerCapture?.(pointerId)) {
      try {
        captureTarget.releasePointerCapture(pointerId);
      } catch {
        // Capture may already be released if the target detached.
      }
    }
    captureTarget = null;
    dragging = false;
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
    frame = 0;
    nextBounds = null;
    onMarqueeChange(null);
  }

  function suppress(event: Event) {
    event.preventDefault();
    event.stopPropagation();
  }

  function begin(event: PointerEvent) {
    const canStart = !start && event.isPrimary && event.button === 0;
    if (canStart) {
      consumeClick = false;
      cancelledPointer = null;
    }
    const target = inspectionTargetFromEvent(event);
    if (!target) return;
    suppress(event);
    if (!canStart || event.pointerType === "touch") return;
    start = event;
    try {
      target.setPointerCapture(event.pointerId);
      captureTarget = target;
    } catch {
      // Window listeners still handle gestures when capture is unavailable.
    }
  }

  function crossedThreshold(from: PointerEvent, to: PointerEvent) {
    return Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) >= dragThreshold;
  }

  function move(event: PointerEvent) {
    if (cancelledPointer === event.pointerId) {
      suppress(event);
      return;
    }
    if (start?.pointerId !== event.pointerId) return;
    if (event.pointerType === "mouse" && !(event.buttons & 1)) {
      cancel();
      return;
    }
    dragging ||= crossedThreshold(start, event);
    if (!dragging) return;
    suppress(event);
    nextBounds = selectionBounds(start, event);
    if (!frame) {
      if (typeof requestAnimationFrame === "function") {
        frame = requestAnimationFrame(() => {
          frame = 0;
          onMarqueeChange(nextBounds);
        });
      } else {
        onMarqueeChange(nextBounds);
      }
    }
  }

  function finish(event: PointerEvent) {
    if (cancelledPointer === event.pointerId) {
      suppress(event);
      cancelledPointer = null;
      return;
    }
    if (start?.pointerId !== event.pointerId) {
      if (inspectionTargetFromEvent(event)) suppress(event);
      return;
    }
    suppress(event);
    if (!dragging && !crossedThreshold(start, event)) {
      clearGesture();
      const target = inspectionTargetAtPoint(
        event.clientX, event.clientY, inspectionTargetFromEvent(event),
      );
      // Disabled controls can emit pointer events without generating a click.
      if (target?.closest?.(":disabled")) {
        consumeClick = true;
        onSelect({ kind: "element", targets: [target] });
      }
      return;
    }

    const bounds = selectionBounds(start, event);
    consumeClick = true;
    clearGesture();
    const members = readAreaSelection(bounds);
    if (members.length) onSelect({
      kind: "area",
      targets: members.map(({ target }) => target),
      relativeRects: members.map(({ relativeRect }) => relativeRect),
    });
  }

  function click(event: MouseEvent) {
    if (event.button !== 0) return;
    if (consumeClick && event.detail > 0) {
      suppress(event);
      consumeClick = false;
      return;
    }
    const eventTarget = inspectionTargetFromEvent(event);
    if (!eventTarget) return;
    suppress(event);
    const target = event.detail > 0 ? inspectionTargetAtPoint(event.clientX, event.clientY, eventTarget) : eventTarget;
    if (target) onSelect({ kind: "element", targets: [target] });
  }

  function cancel() {
    if (!start) return;
    cancelledPointer = start.pointerId;
    consumeClick = true;
    clearGesture();
  }

  function cancelPointer(event: PointerEvent) {
    if (start?.pointerId === event.pointerId) cancel();
  }

  function escape(event: KeyboardEvent) {
    if (event.key === "Escape" && start) {
      suppress(event);
      cancel();
    }
  }

  function preventNativeDrag(event: Event) {
    if (start) suppress(event);
  }

  function preventHostAction(event: Event) {
    if (inspectionTargetFromEvent(event)) suppress(event);
  }

  window.addEventListener("pointerdown", begin, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", finish, true);
  window.addEventListener("pointercancel", cancelPointer, true);
  window.addEventListener("lostpointercapture", cancelPointer, true);
  window.addEventListener("click", click, true);
  window.addEventListener("auxclick", preventHostAction, true);
  window.addEventListener("dblclick", preventHostAction, true);
  window.addEventListener("contextmenu", preventHostAction, true);
  window.addEventListener("keydown", escape, true);
  window.addEventListener("dragstart", preventNativeDrag, true);
  window.addEventListener("selectstart", preventNativeDrag, true);
  window.addEventListener("blur", cancel);

  return () => {
    window.removeEventListener("pointerdown", begin, true);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", finish, true);
    window.removeEventListener("pointercancel", cancelPointer, true);
    window.removeEventListener("lostpointercapture", cancelPointer, true);
    window.removeEventListener("click", click, true);
    window.removeEventListener("auxclick", preventHostAction, true);
    window.removeEventListener("dblclick", preventHostAction, true);
    window.removeEventListener("contextmenu", preventHostAction, true);
    window.removeEventListener("keydown", escape, true);
    window.removeEventListener("dragstart", preventNativeDrag, true);
    window.removeEventListener("selectstart", preventNativeDrag, true);
    window.removeEventListener("blur", cancel);
    clearGesture();
  };
}

export function useInspectionSelection(
  enabled: boolean,
  onSelect: (selection: InspectionSelection) => void,
) {
  const [marquee, setMarquee] = useState<DOMRectReadOnly | null>(null);
  const latestOnSelect = useRef(onSelect);

  useEffect(() => {
    latestOnSelect.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!enabled) return;
    return attachInspectionSelection((selection) => latestOnSelect.current(selection), setMarquee);
  }, [enabled]);

  return marquee;
}
