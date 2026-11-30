export function inspectionParent(element: Element): Element | null {
  if (element.assignedSlot) return element.assignedSlot;
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode?.();
  return typeof ShadowRoot === "function" && root instanceof ShadowRoot ? root.host : null;
}

const overflowClips = (overflow?: string) => /^(auto|scroll|hidden|clip|overlay)$/.test(overflow ?? "");

function createsFixedContainingBlock(style: CSSStyleDeclaration) {
  return (
    (Boolean(style.transform) && style.transform !== "none") ||
    (Boolean(style.perspective) && style.perspective !== "none") ||
    (Boolean(style.filter) && style.filter !== "none") ||
    (Boolean(style.backdropFilter) && style.backdropFilter !== "none") ||
    /\b(layout|paint|strict|content)\b/.test(style.contain ?? "") ||
    /\b(transform|perspective|filter|backdrop-filter)\b/.test(style.willChange ?? "")
  );
}

export function scrollClip(element: Element, position = getComputedStyle(element).position) {
  let top = 0;
  let left = 0;
  let right = document.documentElement.clientWidth;
  let bottom = document.documentElement.clientHeight;
  let active = position !== "fixed";

  for (let parent = inspectionParent(element); parent && parent !== document.documentElement; parent = inspectionParent(parent)) {
    if (parent === document.body) {
      const rootStyle = getComputedStyle(document.documentElement);
      if (!overflowClips(rootStyle?.overflowX) && !overflowClips(rootStyle?.overflowY)) break;
    }

    const parentStyle = getComputedStyle(parent);
    if (!parentStyle) continue;
    if (!active) {
      if (createsFixedContainingBlock(parentStyle)) active = true;
      else continue;
    }

    const { overflowX, overflowY } = parentStyle;
    if (!overflowClips(overflowX) && !overflowClips(overflowY)) continue;

    const rect = parent.getBoundingClientRect();
    const layoutWidth = "offsetWidth" in parent && typeof parent.offsetWidth === "number" ? parent.offsetWidth : 0;
    const layoutHeight = "offsetHeight" in parent && typeof parent.offsetHeight === "number" ? parent.offsetHeight : 0;
    const scaleX = layoutWidth > 0 ? rect.width / layoutWidth : 1;
    const scaleY = layoutHeight > 0 ? rect.height / layoutHeight : 1;
    const x = rect.left + (parent.clientLeft ?? 0) * scaleX;
    const y = rect.top + (parent.clientTop ?? 0) * scaleY;

    if (overflowClips(overflowX)) {
      left = Math.max(left, x);
      right = Math.min(right, x + parent.clientWidth * scaleX);
    }
    if (overflowClips(overflowY)) {
      top = Math.max(top, y);
      bottom = Math.min(bottom, y + parent.clientHeight * scaleY);
    }
  }
  return { top, left, right, bottom };
}

export function describeElement(element: Element) {
  const firstClass = element.classList?.[0];
  const identifier = element.id ? `#${element.id}` : firstClass ? `.${firstClass}` : "";
  return element.localName + identifier;
}

export function visibleBounds(
  rect: DOMRectReadOnly,
  clip: ReturnType<typeof scrollClip>,
) {
  const left = Math.max(rect.left, clip.left);
  const top = Math.max(rect.top, clip.top);
  return new DOMRect(left, top,
    Math.max(0, Math.min(rect.right, clip.right) - left),
    Math.max(0, Math.min(rect.bottom, clip.bottom) - top));
}
