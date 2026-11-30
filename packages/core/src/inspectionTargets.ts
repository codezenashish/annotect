import { inspectionParent } from "./inspectionGeometry.js";

export function inspectionChildren(element: Element) {
  if (element.localName === "slot" && "assignedNodes" in element) {
    const slot = element as HTMLSlotElement;
    if (slot.assignedNodes().length) return slot.assignedElements();
  }
  return Array.from(element.shadowRoot?.children ?? element.children);
}

export function isInspectorUI(element: Element) {
  for (let ancestor: Element | null = element; ancestor; ancestor = inspectionParent(ancestor)) {
    if (ancestor.hasAttribute("data-pageprobe-ui")) return true;
  }
  return false;
}

export function inspectionTargetFromEvent(event: Event) {
  const path = event.composedPath();
  const target = path[0];
  return target instanceof Element && !path.some((node) =>
    node instanceof Element && node.hasAttribute("data-pageprobe-ui"),
  ) ? target : null;
}

export function inspectionTargetAtPoint(x: number, y: number, eventTarget?: Element | null) {
  let target = typeof document.elementFromPoint === "function"
    ? document.elementFromPoint(x, y)
    : eventTarget ?? null;
  // The composed event path also works where ShadowRoot.elementFromPoint is unavailable.
  const visited = new Set<Element>();
  while (target?.shadowRoot && !visited.has(target)) {
    visited.add(target);
    const inner = target.shadowRoot.elementFromPoint?.(x, y);
    if (!inner || inner === target) {
      if (eventTarget && belongsToTarget(eventTarget, target)) target = eventTarget;
      break;
    }
    if (!belongsToTarget(inner, target)) break;
    target = inner;
  }
  return target && !isInspectorUI(target) ? target : null;
}

function belongsToTarget(element: Element, target: Element) {
  for (let ancestor: Element | null = element; ancestor; ancestor = inspectionParent(ancestor)) {
    if (ancestor === target) return true;
  }
  return false;
}

export type InspectionDirection = "parent" | "child" | "previous" | "next";

function isRendered(element: Element, style = getComputedStyle(element)) {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0 && style.visibility === "visible" && style.opacity !== "0";
}

function firstRendered(elements: Element[]) {
  const pending = elements.reverse();
  while (pending.length) {
    const element = pending.pop()!;
    if (element.hasAttribute("data-pageprobe-ui")) continue;
    const style = getComputedStyle(element);
    if (style.display === "none" || style.contentVisibility === "hidden" || style.opacity === "0") continue;
    if (isRendered(element, style)) return element;
    for (const child of inspectionChildren(element).reverse()) pending.push(child);
  }
  return null;
}

export function navigateInspectionTarget(target?: Element | null, direction?: InspectionDirection): Element | null {
  if (!target?.isConnected || isInspectorUI(target) || !isRendered(target)) {
    return firstRendered(inspectionChildren(document.body));
  }
  if (direction === "child") return firstRendered(inspectionChildren(target)) ?? target;
  if (direction === "parent") {
    for (let parent = inspectionParent(target); parent && parent !== document.documentElement; parent = inspectionParent(parent)) {
      if (isRendered(parent)) return parent;
    }
    return target;
  }
  if (!direction) return target;

  const parent = inspectionParent(target);
  if (!parent) return target;
  const siblings = inspectionChildren(parent);
  const index = siblings.indexOf(target);
  if (index < 0) return target;
  const candidates = direction === "next" ? siblings.slice(index + 1) : siblings.slice(0, index).reverse();
  return firstRendered(candidates) ?? target;
}
