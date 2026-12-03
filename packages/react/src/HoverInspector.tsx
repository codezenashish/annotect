import { ScanIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { memo, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { InspectionOutline } from "./InspectionOutline.js";
import { describeElement, inspectionTargetAtPoint, inspectionTargetFromEvent, scrollClip, visibleBounds } from "@annotect/core";
import { designTokens } from "./designTokens.js";
import { useGeometryScheduler } from "./geometrySchedulerContext.js";
import { hoverInspectorStyles, inspectCursorStyles } from "./hoverInspectorStyles.js";
import { outlineStyles, overlayHostStyles } from "./outlineStyles.js";
import type { ContextDetailLevel, ProbeAppearance } from "./annotectAppearance.js";
import { ShadowOverlay } from "./ShadowOverlay.js";

type Point = { x: number; y: number };

const isolatedHoverStyles = overlayHostStyles + designTokens + outlineStyles + hoverInspectorStyles;

function compact(values: string[]) {
  const [top, right, bottom, left] = values;
  if (left !== right) return values.join(" ");
  if (top !== bottom) return [top, right, bottom].join(" ");
  return top === right ? top : [top, right].join(" ");
}

function resolveCornerRadius(radius: string, rect: DOMRect) {
  const [horizontal, vertical = horizontal] = radius.match(/calc\([^)]*\)|\S+/g) ?? ["0px"];
  const resolve = (value: string, size: number) => /^-?[\d.]+%$/.test(value)
    ? `${parseFloat(value) * size / 100}px`
    : value;
  return `${resolve(horizontal, rect.width)} ${resolve(vertical, rect.height)}`;
}

function readElement(element: Element, contextDetail: ContextDetailLevel = "standard") {
  const rect = element.getBoundingClientRect();
  const css = getComputedStyle(element);
  const sides = ["top", "right", "bottom", "left"];
  const padding = sides.map((side) => css.getPropertyValue("padding-" + side));
  const margin = sides.map((side) => css.getPropertyValue("margin-" + side));
  const radius = css.borderRadius;
  // Match the outline's 4px fallback when the target has square corners.
  const corners = [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomRightRadius, css.borderBottomLeftRadius]
    .map((corner) => resolveCornerRadius(radius === "0px" ? "4px" : corner, rect));

  const properties = contextDetail === "compact"
    ? ""
    : [
        contextDetail === "detailed" && css.display && `Display ${css.display}`,
        contextDetail === "detailed" && css.fontSize && `Font ${css.fontSize}`,
        /[1-9]/.test(radius) && "Radius " + radius,
        padding.some((value) => Boolean(parseFloat(value))) && "Padding " + compact(padding),
        margin.some((value) => Boolean(parseFloat(value))) && "Margin " + compact(margin),
      ].filter(Boolean).join(" · ");

  return {
    element, rect, properties, radius, corners,
    viewportWidth: document.documentElement.clientWidth,
    viewportHeight: document.documentElement.clientHeight,
    clip: scrollClip(element, css.position),
    selector: describeElement(element),
    dimensions: `${Number(rect.width.toFixed(1))} × ${Number(rect.height.toFixed(1))} px`,
  };
}

function placeLabel(panel: HTMLElement, rect: DOMRect, pointer: Point | null) {
  const { offsetWidth: width, offsetHeight: height } = panel;
  const { clientWidth: viewportWidth, clientHeight: viewportHeight } = document.documentElement;
  const gutter = parseFloat(getComputedStyle(panel).getPropertyValue("--pp-space-1")) || 4;
  const gap = gutter * 2;
  const x = Math.max(gutter, Math.min(rect.left, Math.max(gutter, viewportWidth - width - gutter)));
  const above = rect.top - height - gap;
  const below = rect.bottom + gap;
  const fits = (y: number) => y >= gutter && y + height <= viewportHeight - gutter;
  const y = fits(above) ? above : fits(below) ? below
    : !pointer || pointer.y >= viewportHeight / 2 ? gutter : Math.max(gutter, viewportHeight - height - gutter);
  panel.style.transform = `translate(${x}px, ${y}px)`;
}

const elementTypes: Readonly<Partial<Record<string, string>>> = {
  a: "Link",
  article: "Article",
  button: "Button",
  form: "Form",
  header: "Header",
  img: "Image",
  input: "Input",
  li: "List item",
  main: "Main",
  nav: "Navigation",
  ol: "List",
  p: "Paragraph",
  section: "Section",
  select: "Select",
  svg: "Graphic",
  textarea: "Text field",
  ul: "List",
  video: "Video",
};

const LayerDetails = memo(function LayerDetails({ tag, selector, dimensions, properties }: {
  tag: string;
  selector: string;
  dimensions: string;
  properties: string;
}) {
  const elementType = /^h[1-6]$/.test(tag)
    ? "Heading"
    : Object.hasOwn(elementTypes, tag) ? elementTypes[tag] : undefined;

  return (
    <>
      <span className="pp-layer-icon"><HugeiconsIcon icon={ScanIcon} size={15} strokeWidth={1.75} /></span>
      <span className="pp-layer-identity">
        <span className="pp-layer-selector"><strong>{tag}</strong>{selector.slice(tag.length)}</span>
        <span className="pp-layer-type">{elementType ?? "Element"}</span>
      </span>
      <span className="pp-layer-size">{dimensions}</span>
      {properties && <span className="pp-layer-properties">{properties}</span>}
    </>
  );
});

export function HoverInspector({ hiddenTargets, paused, appearance, showOutline, showTooltip,
  contextDetail = "standard", keyboardTarget, pointerTarget, onPointerMove }: {
  hiddenTargets: ReadonlySet<Element>;
  paused?: boolean;
  appearance: ProbeAppearance;
  showOutline: boolean;
  showTooltip: boolean;
  contextDetail?: ContextDetailLevel;
  keyboardTarget: Element | null;
  pointerTarget: RefObject<Element | null>;
  onPointerMove: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const isPresent = useIsPresent();
  const [frame, setFrame] = useState<(ReturnType<typeof readElement> & { move: boolean }) | null>(null);
  const [tooltipNode, setTooltipNode] = useState<HTMLDivElement | null>(null);
  const cursor = useRef<(Point & { eventTarget: Element | null }) | null>(null);
  const scheduler = useGeometryScheduler();

  useLayoutEffect(() => {
    if (!isPresent) return;
    let target: Element | null = null;
    let lastFrame: ReturnType<typeof readElement> | null | undefined;
    let subscription: ReturnType<typeof scheduler.subscribe> | null = null;
    let followsInput = Boolean(keyboardTarget);

    function refresh() {
      const move = followsInput;
      followsInput = false;
      const point = cursor.current;
      const next = keyboardTarget?.isConnected ? keyboardTarget : (
        point && inspectionTargetAtPoint(point.x, point.y, point.eventTarget?.isConnected ? point.eventTarget : null)
      );
      if (!keyboardTarget) pointerTarget.current = next;
      if (next !== target) {
        target = next;
        subscription?.updateTargets(next ? [next] : []);
      }
      const geometry = next ? readElement(next, contextDetail) : null;
      const nextFrame = geometry && geometry.rect.width && geometry.rect.height ? geometry : null;
      if (lastFrame && nextFrame && lastFrame.element === nextFrame.element &&
        lastFrame.rect.x === nextFrame.rect.x && lastFrame.rect.y === nextFrame.rect.y &&
        lastFrame.rect.width === nextFrame.rect.width && lastFrame.rect.height === nextFrame.rect.height &&
        lastFrame.radius === nextFrame.radius && lastFrame.selector === nextFrame.selector &&
        lastFrame.properties === nextFrame.properties &&
        lastFrame.viewportWidth === nextFrame.viewportWidth && lastFrame.viewportHeight === nextFrame.viewportHeight &&
        lastFrame.clip.top === nextFrame.clip.top && lastFrame.clip.right === nextFrame.clip.right &&
        lastFrame.clip.bottom === nextFrame.clip.bottom && lastFrame.clip.left === nextFrame.clip.left) return;
      if (lastFrame === nextFrame) return;
      const targetChanged = nextFrame?.element !== lastFrame?.element;
      lastFrame = nextFrame;
      setFrame(nextFrame && { ...nextFrame, move: move && targetChanged });
    }

    subscription = scheduler.subscribe(refresh);

    function move(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const eventTarget = inspectionTargetFromEvent(event);
      cursor.current = { x: event.clientX, y: event.clientY, eventTarget };
      if (keyboardTarget) onPointerMove();
      if (eventTarget !== target || eventTarget?.shadowRoot) {
        followsInput = true;
        scheduler.schedule();
      }
    }

    function leave(event: PointerEvent) {
      if (event.relatedTarget === null) {
        cursor.current = null;
        scheduler.schedule();
      }
    }

    refresh();
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerout", leave, true);
    return () => {
      subscription?.dispose();
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerout", leave, true);
    };
  }, [contextDetail, isPresent, keyboardTarget, onPointerMove, pointerTarget, scheduler]);

  const visibleFrame = frame && !paused && (keyboardTarget || !hiddenTargets.has(frame.element)) ? frame : null;
  const visibleRect = visibleFrame ? visibleBounds(visibleFrame.rect, visibleFrame.clip) : null;
  const isTargetVisible = Boolean(visibleRect && visibleRect.width > 0 && visibleRect.height > 0);

  useLayoutEffect(() => {
    if (!tooltipNode || !visibleRect || !isTargetVisible) return;
    placeLabel(tooltipNode, visibleRect, keyboardTarget ? null : cursor.current);
  }, [isTargetVisible, keyboardTarget, showTooltip, tooltipNode, visibleRect]);

  const cursorStyle = typeof document !== "undefined" && document.head
    ? createPortal(<style data-annotect-ui="">{inspectCursorStyles}</style>, document.head)
    : <style data-annotect-ui="">{inspectCursorStyles}</style>;

  return (
    <>
      {isPresent && cursorStyle}
      <ShadowOverlay appearance={appearance} ariaHidden styles={isolatedHoverStyles}>
        <div className="pp-hover-inspector" data-annotect-ui="" {...appearance} aria-hidden="true" dir="ltr">
          <AnimatePresence propagate>
            {visibleFrame && showOutline && (
              <InspectionOutline
                key="hover-outline"
                bounds={visibleFrame.rect}
                clip={visibleFrame.clip}
                hover={{ move: visibleFrame.move, corners: visibleFrame.corners }}
              />
            )}
          </AnimatePresence>
          {visibleFrame && showTooltip && isTargetVisible && isPresent && (
            <motion.div className="pp-hover-tooltip" ref={setTooltipNode}
              initial={reduceMotion ? false : { opacity: 0.88 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.12 }}
            >
              <LayerDetails
                tag={visibleFrame.element.localName}
                selector={visibleFrame.selector}
                dimensions={visibleFrame.dimensions}
                properties={visibleFrame.properties}
              />
            </motion.div>
          )}
        </div>
      </ShadowOverlay>
    </>
  );
}
