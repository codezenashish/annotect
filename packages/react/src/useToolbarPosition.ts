import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import {
  clampToolbarPosition,
  clearToolbarPosition,
  detectToolbarCorner,
  readToolbarPosition,
  readToolbarCorner,
  resolveToolbarCornerPosition,
  saveToolbarPosition,
  saveToolbarCorner,
  type ToolbarCornerPreset,
  type ToolbarPosition,
} from "./toolbarPosition.js";
import { createResizeObserver } from "./runtimeGuards.js";

interface LauncherDrag {
  pointerId: number;
  startX: number;
  startY: number;
  startPosition: ToolbarPosition;
  toolbarWidth: number;
  toolbarHeight: number;
  onDrag: () => void;
  position?: ToolbarPosition;
}

const dragThreshold = 6;
const keyboardStep = 24;

export function useToolbarPosition(
  toolbar: RefObject<HTMLDivElement | null>,
  expanded: boolean,
  onDrag: () => void,
  projectKey?: string,
) {
  const preferredPosition = useRef<ToolbarPosition | undefined>(undefined);
  const preferredCorner = useRef<ToolbarCornerPreset | "custom" | "default">("default");
  const [position, setPosition] = useState<ToolbarPosition>();
  const [activeCorner, setActiveCorner] = useState<ToolbarCornerPreset | "custom">("bottom-right");
  const drag = useRef<LauncherDrag | null>(null);
  const suppressClick = useRef(false);

  const measure = useCallback(() => {
    const { clientWidth, clientHeight } = document.documentElement;
    const bounds = toolbar.current?.getBoundingClientRect();
    if (!bounds) return;
    return { clientWidth, clientHeight, bounds };
  }, [toolbar]);

  const applyPosition = useCallback((preferred: ToolbarPosition, toolbarWidth: number, toolbarHeight: number) => {
    const { clientWidth, clientHeight } = document.documentElement;
    const next = clampToolbarPosition(preferred, clientWidth, clientHeight, toolbarWidth, toolbarHeight);
    setPosition((current) => current?.right === next.right && current.bottom === next.bottom ? current : next);
    setActiveCorner(detectToolbarCorner(next, clientWidth, clientHeight, toolbarWidth, toolbarHeight));
    return next;
  }, []);

  useLayoutEffect(() => {
    const saved = readToolbarPosition(projectKey);
    const savedCorner = readToolbarCorner(projectKey);
    preferredPosition.current = saved;
    if (!saved) {
      preferredCorner.current = "default";
      setPosition(undefined);
      setActiveCorner("bottom-right");
      return;
    }
    const geometry = measure();
    if (geometry) {
      preferredCorner.current = savedCorner ?? detectToolbarCorner(
        saved, geometry.clientWidth, geometry.clientHeight, geometry.bounds.width, geometry.bounds.height,
      );
      if (savedCorner) setActiveCorner(savedCorner);
      applyPosition(saved, geometry.bounds.width, geometry.bounds.height);
    } else {
      preferredCorner.current = "custom";
      setPosition(saved);
    }
  }, [applyPosition, measure, projectKey]);

  useLayoutEffect(() => {
    const node = toolbar.current;
    if (!node) return;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const reclamp = () => {
      const preferred = drag.current?.position ?? preferredPosition.current;
      if (!preferred) {
        setActiveCorner("bottom-right");
        return;
      }
      const { width, height } = node.getBoundingClientRect();
      if (drag.current) {
        drag.current.toolbarWidth = width;
        drag.current.toolbarHeight = height;
      }
      const { clientWidth, clientHeight } = document.documentElement;
      const corner = preferredCorner.current === "default"
        ? detectToolbarCorner(preferred, clientWidth, clientHeight, width, height)
        : preferredCorner.current;
      const anchored = corner === "custom"
        ? preferred
        : resolveToolbarCornerPosition(corner, clientWidth, clientHeight, width, height);
      const next = applyPosition(anchored, width, height);
      if (!drag.current && preferredPosition.current && corner !== "custom") {
        preferredPosition.current = next;
        saveToolbarPosition(next, projectKey);
      }
    };
    const observer = createResizeObserver(() => {
      if (resizeTimer !== undefined) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(reclamp, 120);
    });
    observer?.observe(node);
    window.addEventListener("resize", reclamp);
    reclamp();
    return () => {
      observer?.disconnect();
      if (resizeTimer !== undefined) clearTimeout(resizeTimer);
      window.removeEventListener("resize", reclamp);
    };
  }, [applyPosition, expanded, toolbar]);

  function start(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    const geometry = measure();
    if (!geometry) return;
    const { bounds, clientWidth, clientHeight } = geometry;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Window listeners also track the gesture if capture is unavailable.
    }
    drag.current = {
      pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      startPosition: { right: clientWidth - bounds.right, bottom: clientHeight - bounds.bottom },
      toolbarWidth: bounds.width, toolbarHeight: bounds.height,
      onDrag,
    };
  }

  useLayoutEffect(() => {
    function move(event: PointerEvent) {
      const gesture = drag.current;
      if (gesture?.pointerId !== event.pointerId) return;
      const offsetX = event.clientX - gesture.startX;
      const offsetY = event.clientY - gesture.startY;
      if (!gesture.position && Math.hypot(offsetX, offsetY) < dragThreshold) return;
      event.preventDefault();
      event.stopPropagation();
      if (!gesture.position) gesture.onDrag();
      suppressClick.current = true;
      gesture.position = applyPosition({
        right: gesture.startPosition.right - offsetX,
        bottom: gesture.startPosition.bottom - offsetY,
      }, gesture.toolbarWidth, gesture.toolbarHeight);
      preferredCorner.current = detectToolbarCorner(
        gesture.position, document.documentElement.clientWidth, document.documentElement.clientHeight,
        gesture.toolbarWidth, gesture.toolbarHeight,
      );
    }

    function finish(event: PointerEvent) {
      const gesture = drag.current;
      if (gesture?.pointerId !== event.pointerId) return;
      move(event);
      drag.current = null;
      if (gesture.position) {
        preferredPosition.current = gesture.position;
        preferredCorner.current = detectToolbarCorner(
          gesture.position, document.documentElement.clientWidth, document.documentElement.clientHeight,
          gesture.toolbarWidth, gesture.toolbarHeight,
        );
        saveToolbarCorner(preferredCorner.current === "custom" ? undefined : preferredCorner.current, projectKey);
        saveToolbarPosition(gesture.position, projectKey);
      }
    }

    function cancel() {
      const gesture = drag.current;
      drag.current = null;
      if (gesture?.position) applyPosition(gesture.startPosition, gesture.toolbarWidth, gesture.toolbarHeight);
    }

    function cancelPointer(event: PointerEvent) {
      if (drag.current?.pointerId === event.pointerId) cancel();
    }

    function resetClick(event: PointerEvent) {
      if (!event.isPrimary) return;
      cancel();
      suppressClick.current = false;
    }

    function consumeClick(event: MouseEvent) {
      if (!event.detail || !suppressClick.current) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    }

    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", cancelPointer, true);
    window.addEventListener("lostpointercapture", cancelPointer, true);
    window.addEventListener("pointerdown", resetClick, true);
    window.addEventListener("click", consumeClick, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", cancelPointer, true);
      window.removeEventListener("lostpointercapture", cancelPointer, true);
      window.removeEventListener("pointerdown", resetClick, true);
      window.removeEventListener("click", consumeClick, true);
      window.removeEventListener("blur", cancel);
    };
  }, [applyPosition, projectKey]);

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const offsets: Record<string, readonly [number, number]> = {
      ArrowLeft: [keyboardStep, 0], ArrowRight: [-keyboardStep, 0],
      ArrowUp: [0, keyboardStep], ArrowDown: [0, -keyboardStep],
    };
    if (!Object.hasOwn(offsets, event.key)) return;
    const geometry = measure();
    if (!geometry) return;
    const { bounds, clientWidth, clientHeight } = geometry;
    event.preventDefault();
    event.stopPropagation();
    const [right, bottom] = offsets[event.key];
    onDrag();
    const next = applyPosition({
      right: clientWidth - bounds.right + right,
      bottom: clientHeight - bounds.bottom + bottom,
    }, bounds.width, bounds.height);
    preferredCorner.current = detectToolbarCorner(next, clientWidth, clientHeight, bounds.width, bounds.height);
    saveToolbarCorner(preferredCorner.current === "custom" ? undefined : preferredCorner.current, projectKey);
    preferredPosition.current = next;
    saveToolbarPosition(next, projectKey);
  }

  const applySavedPosition = useCallback((nextPosition: ToolbarPosition) => {
    const geometry = measure();
    const next = geometry
      ? applyPosition(nextPosition, geometry.bounds.width, geometry.bounds.height)
      : nextPosition;
    preferredCorner.current = geometry
      ? detectToolbarCorner(next, geometry.clientWidth, geometry.clientHeight, geometry.bounds.width, geometry.bounds.height)
      : "custom";
    saveToolbarCorner(preferredCorner.current === "custom" ? undefined : preferredCorner.current, projectKey);
    preferredPosition.current = next;
    if (!geometry) {
      setPosition(next);
    }
    saveToolbarPosition(next, projectKey);
  }, [applyPosition, measure, projectKey]);

  const setCornerPreset = useCallback((preset: ToolbarCornerPreset) => {
    if (preset === "bottom-right") {
      preferredPosition.current = undefined;
      preferredCorner.current = "default";
      saveToolbarCorner(undefined, projectKey);
      setPosition(undefined);
      setActiveCorner("bottom-right");
      clearToolbarPosition(projectKey);
      return;
    }
    const geometry = measure();
    if (!geometry) return;
    const next = resolveToolbarCornerPosition(
      preset,
      geometry.clientWidth,
      geometry.clientHeight,
      geometry.bounds.width,
      geometry.bounds.height,
    );
    preferredPosition.current = next;
    preferredCorner.current = preset;
    saveToolbarCorner(preset, projectKey);
    setPosition(next);
    setActiveCorner(preset);
    saveToolbarPosition(next, projectKey);
  }, [measure, projectKey]);

  const resetPosition = useCallback(() => {
    preferredPosition.current = undefined;
    preferredCorner.current = "default";
    saveToolbarCorner(undefined, projectKey);
    setPosition(undefined);
    setActiveCorner("bottom-right");
    clearToolbarPosition(projectKey);
  }, [projectKey]);

  const handleLostPointerCapture = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    const gesture = drag.current;
    if (gesture?.pointerId !== event.pointerId) return;
    drag.current = null;
    if (gesture.position) applyPosition(gesture.startPosition, gesture.toolbarWidth, gesture.toolbarHeight);
  }, [applyPosition]);

  return {
    position,
    activeCorner,
    setCornerPreset,
    applySavedPosition,
    resetPosition,
    launcherEvents: {
      onPointerDown: start,
      onLostPointerCapture: handleLostPointerCapture,
      onKeyDown: moveWithKeyboard,
    },
  };
}
