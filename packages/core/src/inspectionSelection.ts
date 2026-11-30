import { scrollClip, visibleBounds } from "./inspectionGeometry.js";

const atomicSelector = 'button, a[href], input, select, textarea, summary, [role~="button"], [role~="link"], svg, img';
const groupableSelector = `${atomicSelector}, [role], [tabindex], article, section, main`;
const partialTextSelector = "h1, h2, h3, h4, h5, h6, p, li, blockquote, pre";
const maxGroupSize = 50;

export interface RelativeSelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function selectionBounds(start: PointerEvent, end: PointerEvent) {
  const clamp = (value: number, limit: number) => Math.max(0, Math.min(value, limit));
  const { clientWidth, clientHeight } = document.documentElement;
  const x = clamp(start.clientX, clientWidth);
  const y = clamp(start.clientY, clientHeight);
  const endX = clamp(end.clientX, clientWidth);
  const endY = clamp(end.clientY, clientHeight);
  return new DOMRectReadOnly(Math.min(x, endX), Math.min(y, endY), Math.abs(endX - x), Math.abs(endY - y));
}

function overlaps(rect: DOMRectReadOnly, area: DOMRectReadOnly, allowPartial: boolean) {
  const width = Math.min(rect.right, area.right) - Math.max(rect.left, area.left);
  const height = Math.min(rect.bottom, area.bottom) - Math.max(rect.top, area.top);
  if (width <= 0 || height <= 0) return false;
  if (width >= rect.width - 1 && height >= rect.height - 1) return true;
  return allowPartial && width * height >= rect.width * rect.height * .5;
}

export function readAreaSelection(area: DOMRectReadOnly) {
  const selected = new Map<Element, RelativeSelectionRect>();
  const candidates = Array.from(document.body?.children ?? []).reverse()
    .map((element): { element: Element; fallback: Element | null } => ({ element, fallback: null }));

  while (candidates.length) {
    const { element, fallback } = candidates.pop()!;
    if (element.matches("[data-pageprobe-ui], script, style, template, noscript")) continue;
    const isLeafTextContent = element.matches(partialTextSelector) || element.childElementCount === 0;
    const allowPartial = element.matches(groupableSelector) || isLeafTextContent;
    const { visibility, position, opacity, display, contentVisibility } = getComputedStyle(element);
    if (opacity === "0" || display === "none" || contentVisibility === "hidden") continue;
    const rect = element.getBoundingClientRect();
    let childFallback = fallback;
    if (visibility === "visible" && overlaps(rect, area, allowPartial)) {
      const bounds = visibleBounds(rect, scrollClip(element, position));
      if (overlaps(bounds, area, allowPartial)) {
        if (fallback) selected.delete(fallback);
        selected.set(element, {
          x: bounds.left - area.left,
          y: bounds.top - area.top,
          width: bounds.width,
          height: bounds.height,
        });
        if (element.matches(atomicSelector)) continue;
        childFallback = element;
      }
    }

    if (element.localName === "svg") continue;
    const assigned = element instanceof HTMLSlotElement ? element.assignedElements({ flatten: true }) : [];
    const children = assigned.length ? assigned : Array.from(element.shadowRoot?.children ?? element.children);
    for (let index = children.length - 1; index >= 0; index--) {
      candidates.push({ element: children[index], fallback: childFallback });
    }
  }
  return Array.from(selected, ([target, relativeRect]) => ({ target, relativeRect })).slice(0, maxGroupSize);
}

export function elementsInSelection(area: DOMRectReadOnly) {
  return readAreaSelection(area).map(({ target }) => target);
}
