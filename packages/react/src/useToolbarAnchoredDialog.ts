import { useLayoutEffect, type RefObject } from "react";
import { createResizeObserver } from "./runtimeGuards.js";

interface ToolbarAnchoredDialogOptions {
  open: boolean;
  panel: RefObject<HTMLElement | null>;
  anchor: RefObject<HTMLElement | null>;
  trigger: RefObject<HTMLElement | null>;
  anchorRight?: number;
  anchorBottom?: number;
  onClose: (restoreFocus: boolean) => void;
  onOpen?: () => void;
}

/**
 * Positions a toolbar-anchored dialog within the visual viewport and handles outside/Escape dismissal.
 */
export function useToolbarAnchoredDialog({
  open,
  panel,
  anchor,
  trigger,
  anchorRight,
  anchorBottom,
  onClose,
  onOpen,
}: ToolbarAnchoredDialogOptions) {
  useLayoutEffect(() => {
    const node = panel.current;
    const toolbar = anchor.current;
    if (!open || !node || !toolbar) return;

    const viewport = window.visualViewport;
    const gutter = parseFloat(getComputedStyle(node).getPropertyValue("--pp-space-2")) || 8;

    function place() {
      if (!node || !toolbar) return;
      const bounds = toolbar.getBoundingClientRect();
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const width = Math.min(viewport?.width ?? Infinity, document.documentElement.clientWidth);
      const height = Math.min(viewport?.height ?? Infinity, document.documentElement.clientHeight);
      const above = Math.max(0, Math.min(top + height, bounds.top) - top - gutter * 2);
      const below = Math.max(0, top + height - Math.max(top, bounds.bottom) - gutter * 2);
      const placeAbove = above >= below;

      node.style.setProperty("--pp-settings-width", `${Math.max(0, width - gutter * 2)}px`);
      node.style.setProperty("--pp-settings-height", `${placeAbove ? above : below}px`);

      const panelLeft = Math.max(
        left + gutter,
        Math.min(bounds.left + (bounds.width - node.offsetWidth) / 2, left + width - gutter - node.offsetWidth),
      );
      const button = trigger.current?.getBoundingClientRect() ?? bounds;
      const arrow = button.left + button.width / 2 - panelLeft;
      node.style.setProperty("--pp-arrow-x", `${Math.max(16, Math.min(arrow, node.offsetWidth - 16))}px`);
      node.dataset.side = placeAbove ? "above" : "below";
      node.style.left = `${panelLeft}px`;
      node.style.top = `${placeAbove
        ? Math.min(top + height, bounds.top) - gutter - node.offsetHeight
        : Math.max(top, bounds.bottom) + gutter}px`;
    }

    place();
    const observer = createResizeObserver(place);
    observer?.observe(node);
    observer?.observe(toolbar);
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    onOpen?.();

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    };
  }, [anchor, anchorBottom, anchorRight, onOpen, open, panel, trigger]);

  useLayoutEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      const path = event.composedPath();
      if ((panel.current && path.includes(panel.current)) ||
          (anchor.current && path.includes(anchor.current))) return;
      onClose(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    }
    window.addEventListener("pointerdown", dismissOutside, true);
    window.addEventListener("keydown", dismissOnEscape, true);
    return () => {
      window.removeEventListener("pointerdown", dismissOutside, true);
      window.removeEventListener("keydown", dismissOnEscape, true);
    };
  }, [anchor, onClose, open, panel]);
}
