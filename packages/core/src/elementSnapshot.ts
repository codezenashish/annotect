import { MAX_SNAPSHOT_TEXT_LENGTH, type ElementSnapshot } from "@visor/protocol";
import type { PageProbeBridge } from "./bridge.js";
import { inspectionParent } from "./inspectionGeometry.js";

const privateSelector = "input, textarea, select, [contenteditable], [data-pageprobe-private]";
const excludedTextSelector = `${privateSelector}, script, style, template, [hidden]`;

export function isPrivateElement(element: Element): boolean {
  for (let current: Element | null = element; current; current = inspectionParent(current)) {
    if (current.matches(privateSelector)) return true;
    if (current.assignedSlot && current.parentElement?.closest(privateSelector)) return true;
  }
  return false;
}

function readText(element: Element) {
  if (element.matches(excludedTextSelector)) return undefined;

  // Visit elements as well as text so private subtrees can be pruned.
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element && node.matches(excludedTextSelector)) return NodeFilter.FILTER_REJECT;
      const slot = node instanceof Element || node instanceof Text ? node.assignedSlot : null;
      return slot && isPrivateElement(slot) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let text = "";
  for (let visited = 0; visited < 500 && text.length < MAX_SNAPSHOT_TEXT_LENGTH; visited++) {
    const node = walker.nextNode();
    if (!node) break;
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent?.slice(0, MAX_SNAPSHOT_TEXT_LENGTH - text.length) ?? "";
    }
  }
  return text.trim() || undefined;
}

const snapshotStyleKeys = [
  "display", "position", "width", "height", "margin", "padding", "fontSize", "lineHeight",
  "color", "backgroundColor", "flexDirection", "justifyContent", "alignItems", "gap", "overflow",
] as const;

const detailedSnapshotStyleKeys = [
  ...snapshotStyleKeys,
  "fontWeight", "textAlign", "whiteSpace", "borderRadius", "borderWidth", "opacity",
  "gridTemplateColumns", "gridTemplateRows", "flexWrap", "boxShadow",
] as const;

function collectElementDetails(element: Element, privateElement: boolean, detailed = false) {
  const computedStyle = privateElement ? undefined : window.getComputedStyle(element);
  const computedStyles: Record<string, string> = {};
  if (computedStyle) {
    for (const key of detailed ? detailedSnapshotStyleKeys : snapshotStyleKeys) {
      const value = computedStyle[key];
      if (typeof value === "string" && value) computedStyles[key] = value.slice(0, 256);
    }
  }

  return {
    htmlTagName: element.localName.toLowerCase().slice(0, 128),
    id: privateElement ? undefined : element.id.slice(0, 256) || undefined,
    cssClassName: privateElement ? undefined : element.getAttribute("class")?.slice(0, 1024) || undefined,
    computedStyles,
  };
}

export function readElementDetails(
  element: Element,
): Pick<ElementSnapshot, "htmlTagName" | "id" | "cssClassName" | "computedStyles"> {
  return collectElementDetails(element, isPrivateElement(element));
}

export function createElementSnapshot(element: Element): ElementSnapshot {
  const boundingRect = element.getBoundingClientRect();
  const privateElement = isPrivateElement(element);
  return {
    ...collectElementDetails(element, privateElement, true),
    textContent: privateElement ? undefined : readText(element),
    boundingRect: {
      x: boundingRect.x,
      y: boundingRect.y,
      width: boundingRect.width,
      height: boundingRect.height,
    },
  };
}

export async function sendElementSnapshot(snapshot: ElementSnapshot, bridge: PageProbeBridge): Promise<void> {
  await bridge.sendSnapshot(snapshot);
}

export async function inspectAndSendElement(element: Element, bridge: PageProbeBridge): Promise<ElementSnapshot> {
  const snapshot = createElementSnapshot(element);
  await sendElementSnapshot(snapshot, bridge);
  return snapshot;
}
