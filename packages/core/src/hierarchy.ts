import { sanitizeComponentMetadata } from "./feedbackExport.js";
import { isPrivateElement } from "./elementSnapshot.js";
import { createElementLocator, createLiveElementRegistry, type ElementLocator, type LiveElementRegistry } from "./annotations.js";
import { describeElement, inspectionParent } from "./inspectionGeometry.js";
import { inspectionChildren, isInspectorUI } from "./inspectionTargets.js";

export const DEFAULT_HIERARCHY_MAX_ANCESTORS = 12;
export const DEFAULT_HIERARCHY_MAX_CHILDREN = 20;
export const DEFAULT_HIERARCHY_MAX_CHILD_DEPTH = 2;
export const DEFAULT_HIERARCHY_MAX_NODES = 64;
export const DEFAULT_HIERARCHY_MAX_COMPONENT_ANCESTORS = 12;

export type ComponentResolutionStatus = "resolved" | "unknown";

export interface ComponentSourceMetadata {
  readonly name?: string;
  readonly sourceFile?: string;
  readonly sourceLine?: number;
}

export interface ComponentHierarchyEntry {
  readonly name: string | null;
  readonly status: ComponentResolutionStatus;
  readonly framework?: string;
  readonly source: "adapter" | "none";
}

export interface ComponentHierarchyInfo {
  readonly current: ComponentHierarchyEntry;
  readonly ancestors: readonly ComponentHierarchyEntry[];
  readonly truncatedAncestors: boolean;
}

export interface ComponentHierarchyAdapterResult {
  /** Workspace-relative source path supplied by the host adapter. */
  readonly sourceFile?: string | null;
  /** One-based source line supplied by the host adapter. */
  readonly sourceLine?: number | null;
  readonly name?: string | null;
  readonly framework?: string | null;
  readonly ancestors?: readonly {
    readonly name?: string | null;
    readonly framework?: string | null;
  }[];
}

export interface ComponentHierarchyAdapter {
  resolveElementComponent(element: Element): ComponentHierarchyAdapterResult | null | undefined;
}

export interface DomHierarchyNode {
  readonly refKey: string;
  readonly label: string;
  readonly tagName: string;
  readonly id?: string;
  readonly className?: string;
  readonly locator: ElementLocator;
  readonly isShadowHost: boolean;
  readonly childCount: number;
  readonly truncatedChildren: boolean;
  readonly component: ComponentHierarchyEntry;
  readonly children: readonly DomHierarchyNode[];
}

export interface ElementHierarchySnapshot {
  readonly target: DomHierarchyNode;
  readonly ancestors: readonly Omit<DomHierarchyNode, "children">[];
  readonly ancestorsTruncated: boolean;
  readonly totalCapturedNodes: number;
  readonly truncatedTree: boolean;
  readonly componentHierarchy: ComponentHierarchyInfo;
}

export interface CaptureHierarchyOptions {
  liveElements?: Pick<LiveElementRegistry, "register">;
  adapter?: ComponentHierarchyAdapter;
  maxAncestors?: number;
  maxChildren?: number;
  maxChildDepth?: number;
  maxNodes?: number;
  maxComponentAncestors?: number;
}

const EXCLUDED_HIERARCHY_TAGS = new Set(["script", "style", "template", "noscript"]);

function isIncludedDomElement(element: Element): boolean {
  const tag = element.localName.toLowerCase();
  if (EXCLUDED_HIERARCHY_TAGS.has(tag)) return false;
  return !isInspectorUI(element);
}

function unknownComponentEntry(): ComponentHierarchyEntry {
  return { name: null, status: "unknown", source: "none" };
}

function normalizeComponentEntry(
  raw: { readonly name?: string | null; readonly framework?: string | null } | null | undefined,
): ComponentHierarchyEntry {
  const name = typeof raw?.name === "string" ? raw.name.trim() : "";
  if (!name) return unknownComponentEntry();
  const framework = typeof raw?.framework === "string" ? raw.framework.trim() : "";
  return {
    name: name.slice(0, 128),
    status: "resolved",
    ...(framework ? { framework: framework.slice(0, 64) } : {}),
    source: "adapter",
  };
}

function resolveAdapterMetadata(
  element: Element,
  adapter?: ComponentHierarchyAdapter,
  maxComponentAncestors = DEFAULT_HIERARCHY_MAX_COMPONENT_ANCESTORS,
): ComponentHierarchyInfo {
  if (!adapter || typeof adapter.resolveElementComponent !== "function") {
    return {
      current: unknownComponentEntry(),
      ancestors: [],
      truncatedAncestors: false,
    };
  }

  try {
    const raw = adapter.resolveElementComponent(element);
    if (!raw) {
      return {
        current: unknownComponentEntry(),
        ancestors: [],
        truncatedAncestors: false,
      };
    }

    const current = normalizeComponentEntry(raw);
    const rawAncestors = Array.isArray(raw.ancestors) ? raw.ancestors : [];
    const truncatedAncestors = rawAncestors.length > maxComponentAncestors;
    const boundedAncestors = rawAncestors.slice(0, maxComponentAncestors).map(normalizeComponentEntry);

    return {
      current,
      ancestors: boundedAncestors,
      truncatedAncestors,
    };
  } catch {
    return {
      current: unknownComponentEntry(),
      ancestors: [],
      truncatedAncestors: false,
    };
  }
}

/** Captures only metadata reported by the host adapter for this exact target. */
export function captureElementComponent(
  element: Element,
  adapter?: ComponentHierarchyAdapter,
): ComponentSourceMetadata | undefined {
  if (!adapter || isPrivateElement(element)) return undefined;
  try {
    const raw = adapter.resolveElementComponent(element);
    const name = typeof raw?.name === "string" ? raw.name.trim().slice(0, 128) : undefined;
    const sourceFile = typeof raw?.sourceFile === "string" ? raw.sourceFile.trim().slice(0, 512) : undefined;
    const sourceLine = typeof raw?.sourceLine === "number" ? raw.sourceLine : undefined;
    return sanitizeComponentMetadata({ name, sourceFile, sourceLine });
  } catch {
    return undefined;
  }
}

function readFilteredChildren(element: Element): Element[] {
  return inspectionChildren(element).filter(isIncludedDomElement);
}

function buildNodeBase(
  element: Element,
  register: (node: Element) => string,
  component: ComponentHierarchyEntry,
  childCount: number,
  truncatedChildren: boolean,
): Omit<DomHierarchyNode, "children"> {
  const privateElement = isPrivateElement(element);
  const rawClass = privateElement ? undefined : element.getAttribute?.("class")?.trim();
  const rawId = privateElement ? undefined : element.id?.trim();

  return {
    refKey: register(element),
    label: describeElement(element),
    tagName: element.localName.toLowerCase().slice(0, 128),
    ...(rawId ? { id: rawId.slice(0, 256) } : {}),
    ...(rawClass ? { className: rawClass.slice(0, 256) } : {}),
    locator: createElementLocator(element),
    isShadowHost: Boolean(element.shadowRoot),
    childCount,
    truncatedChildren,
    component,
  };
}

/**
 * Captures bounded DOM ancestor/child context and optional framework component metadata
 * without retaining strong DOM element references.
 */
export function captureElementHierarchy(
  element: Element,
  options: CaptureHierarchyOptions = {},
): ElementHierarchySnapshot {
  const maxAncestors = Math.max(0, Math.floor(options.maxAncestors ?? DEFAULT_HIERARCHY_MAX_ANCESTORS));
  const maxChildren = Math.max(0, Math.floor(options.maxChildren ?? DEFAULT_HIERARCHY_MAX_CHILDREN));
  const maxChildDepth = Math.max(0, Math.floor(options.maxChildDepth ?? DEFAULT_HIERARCHY_MAX_CHILD_DEPTH));
  const maxNodes = Math.max(1, Math.floor(options.maxNodes ?? DEFAULT_HIERARCHY_MAX_NODES));
  const maxComponentAncestors = Math.max(
    0,
    Math.floor(options.maxComponentAncestors ?? DEFAULT_HIERARCHY_MAX_COMPONENT_ANCESTORS),
  );

  const registry = options.liveElements ?? createLiveElementRegistry();
  const register = (node: Element) => registry.register(node);

  const ancestorElements: Element[] = [];
  let ancestorsTruncated = false;
  let currentParent = inspectionParent(element);
  const rootDocElement = typeof document !== "undefined" ? document.documentElement : null;

  while (currentParent && currentParent !== rootDocElement && !isInspectorUI(currentParent)) {
    if (isIncludedDomElement(currentParent)) {
      if (ancestorElements.length >= maxAncestors) {
        ancestorsTruncated = true;
        break;
      }
      ancestorElements.unshift(currentParent);
    }
    currentParent = inspectionParent(currentParent);
  }

  let totalCapturedNodes = 1 + ancestorElements.length;
  let truncatedTree = ancestorsTruncated;

  const ancestors = ancestorElements.map((ancestor) => {
    const children = readFilteredChildren(ancestor);
    const component = resolveAdapterMetadata(ancestor, options.adapter, maxComponentAncestors).current;
    return buildNodeBase(ancestor, register, component, children.length, false);
  });

  function buildSubtree(node: Element, depth: number, componentOverride?: ComponentHierarchyEntry): DomHierarchyNode {
    const filteredChildren = readFilteredChildren(node);
    const component = componentOverride ?? resolveAdapterMetadata(node, options.adapter, maxComponentAncestors).current;

    if (depth >= maxChildDepth || maxChildren === 0 || filteredChildren.length === 0) {
      const truncated = filteredChildren.length > 0;
      if (truncated) truncatedTree = true;
      return {
        ...buildNodeBase(node, register, component, filteredChildren.length, truncated),
        children: [],
      };
    }

    const children: DomHierarchyNode[] = [];
    for (const child of filteredChildren) {
      if (children.length >= maxChildren || totalCapturedNodes >= maxNodes) {
        truncatedTree = true;
        break;
      }
      totalCapturedNodes += 1;
      children.push(buildSubtree(child, depth + 1));
    }

    const truncatedChildren = children.length < filteredChildren.length;
    if (truncatedChildren) truncatedTree = true;

    return {
      ...buildNodeBase(node, register, component, filteredChildren.length, truncatedChildren),
      children,
    };
  }

  const componentHierarchy = resolveAdapterMetadata(element, options.adapter, maxComponentAncestors);
  const target = buildSubtree(element, 0, componentHierarchy.current);

  return {
    target,
    ancestors,
    ancestorsTruncated,
    totalCapturedNodes,
    truncatedTree,
    componentHierarchy,
  };
}
