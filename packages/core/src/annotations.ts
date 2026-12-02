import type { ElementSnapshot } from "@annotect/protocol";
import { isPrivateElement } from "./elementSnapshot.js";
import { describeElement } from "./inspectionGeometry.js";
import type { ComponentSourceMetadata } from "./hierarchy.js";
import type { RelativeSelectionRect } from "./inspectionSelection.js";
export type { RelativeSelectionRect };

export const ANNOTATION_SCHEMA_VERSION = 1;
export const DEFAULT_MAX_ANNOTATION_HISTORY = 100;

export type AnnotationPriority = "low" | "medium" | "high";

export const annotationPriorities: readonly AnnotationPriority[] = ["low", "medium", "high"];

/** Reserved screenshot attachment metadata for V21; capture is not implemented yet. */
export interface ReservedScreenshotAttachment {
  readonly status: "unavailable";
}

export type AnnotationKind = "element" | "area";

export interface ElementLocator {
  readonly selector: string;
  readonly shadowPath?: readonly string[];
  readonly tagName: string;
  readonly id?: string;
}

export interface AnnotationElementReference {
  readonly refKey: string;
  readonly label: string;
  readonly locator: ElementLocator;
  readonly snapshot?: ElementSnapshot;
  readonly component?: ComponentSourceMetadata;
  readonly relativeRect?: RelativeSelectionRect;
}

export interface AnnotationRecord {
  readonly id: string;
  readonly number: number;
  readonly kind: AnnotationKind;
  readonly comment: string;
  readonly groupName?: string;
  readonly priority?: AnnotationPriority;
  readonly hidden?: boolean;
  /** Reserved for V21 screenshot context capture. */
  readonly screenshot?: ReservedScreenshotAttachment;
  readonly elements: readonly AnnotationElementReference[];
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface SerializedAnnotationStore {
  readonly version: typeof ANNOTATION_SCHEMA_VERSION;
  readonly annotations: readonly AnnotationRecord[];
}

export interface CreateAnnotationInput {
  kind: AnnotationKind;
  comment: string;
  groupName?: string;
  priority?: AnnotationPriority;
  hidden?: boolean;
  screenshot?: ReservedScreenshotAttachment;
  elements: readonly AnnotationElementReference[];
}

export interface UpdateAnnotationPatch {
  comment?: string;
  groupName?: string;
  priority?: AnnotationPriority;
  hidden?: boolean;
  screenshot?: ReservedScreenshotAttachment;
}

export type AnnotationCommandType = "add" | "update" | "delete";

export interface AnnotationCommandResult {
  readonly type: AnnotationCommandType;
  readonly affectedIds: readonly string[];
}

export interface AnnotationStoreOptions {
  initialAnnotations?: readonly AnnotationRecord[];
  maxHistory?: number;
  createId?: () => string;
  now?: () => number;
}

export interface AnnotationStore {
  getAnnotations(): readonly AnnotationRecord[];
  getAnnotation(id: string): AnnotationRecord | undefined;
  getCount(): number;
  canUndo(): boolean;
  canRedo(): boolean;
  add(input: CreateAnnotationInput): AnnotationRecord;
  update(id: string, patch: UpdateAnnotationPatch): AnnotationRecord | undefined;
  /** Restores visibility for all individually hidden annotations as a single undoable command. */
  showAll(): readonly AnnotationRecord[];
  remove(id: string): boolean;
  /** Removes multiple annotations as a single atomic undoable command (used by V10/V14). */
  removeMany(ids: readonly string[]): readonly AnnotationRecord[];
  /** Clears all annotations as a single atomic undoable command. */
  clear(): readonly AnnotationRecord[];
  undo(): AnnotationCommandResult | null;
  redo(): AnnotationCommandResult | null;
  serialize(): SerializedAnnotationStore;
  subscribe(listener: (annotations: readonly AnnotationRecord[]) => void): () => void;
}

export type AnnotationTargetStatus = "resolved" | "partial" | "unresolved";

export interface AnnotationTargetState {
  readonly status: AnnotationTargetStatus;
  readonly resolvedElements: readonly Element[];
  readonly resolvedCount: number;
  readonly totalCount: number;
  readonly missingIndices: readonly number[];
}

export interface LiveElementRegistryOptions {
  readonly initialAnnotations?: readonly Pick<AnnotationRecord, "elements">[];
  readonly createKey?: () => string;
}

export interface LiveElementRegistry {
  register(element: Element): string;
  createElementReference(
    element: Element,
    options?: Pick<AnnotationElementReference, "snapshot" | "relativeRect" | "component">,
  ): AnnotationElementReference;
  seedAnnotations(annotations: readonly Pick<AnnotationRecord, "elements">[]): void;
  resolve(reference: Pick<AnnotationElementReference, "refKey" | "locator" | "snapshot">): Element | null;
  resolveAll(references: readonly Pick<AnnotationElementReference, "refKey" | "locator" | "snapshot">[]): Element[];
  pruneDisconnected(): number;
  isDisposed(): boolean;
  dispose(): void;
}

interface AnnotationCommand {
  readonly type: AnnotationCommandType;
  readonly affectedIds: readonly string[];
  execute(): void;
  undo(): void;
  /** Numbers referenced by this command so newly created annotations avoid collisions while reachable. */
  referencedNumbers(): readonly number[];
}

const MAX_DETACHED_KEY_CACHE = 1000;
let fallbackIdCounter = 0;

function defaultCreateId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  fallbackIdCounter += 1;
  return `ann-${Date.now().toString(36)}-${fallbackIdCounter.toString(36)}`;
}

function escapeCssIdentifier(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
}

function isUniqueSelector(root: ParentNode, selector: string, target: Element): boolean {
  try {
    const matches = root.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === target;
  } catch {
    return false;
  }
}

const stableSelectorValue = /^[a-z_][a-z0-9_-]{0,79}$/i;
const generatedIdentifier = /(?:^|[-_])(?:css|sc|jsx|react-aria)[-_]|[a-f0-9]{8,}|\d{5,}/i;
const sensitiveIdentifier = /password|passwd|secret|token|api[-_]?key|auth|cookie|session/i;
const testAttributes = ["data-testid", "data-test", "data-cy"];

function isStableSelectorValue(value: string | null | undefined): value is string {
  return Boolean(value && stableSelectorValue.test(value) &&
    !generatedIdentifier.test(value) && !sensitiveIdentifier.test(value));
}

function stableSelector(element: Element, tag: string, root: ParentNode): string | undefined {
  const candidates: string[] = [];
  if (isStableSelectorValue(element.id)) {
    candidates.push(`#${escapeCssIdentifier(element.id)}`);
  }
  for (const attribute of testAttributes) {
    const value = element.getAttribute?.(attribute);
    if (isStableSelectorValue(value)) {
      candidates.push(`[${attribute}="${value}"]`);
    }
  }
  for (const className of (element.getAttribute?.("class") ?? "").split(/\s+/).slice(0, 5)) {
    if (isStableSelectorValue(className)) {
      candidates.push(`${tag}.${escapeCssIdentifier(className)}`);
    }
  }
  return candidates.find((candidate) => isUniqueSelector(root, candidate, element));
}

function buildSelectorWithinRoot(element: Element, root: ParentNode, privateElement: boolean): string {
  const segments: string[] = [];
  let current: Element | null = element;
  let structuralFallback: string | undefined;

  while (current) {
    const target: Element = current;
    const tag = escapeCssIdentifier(target.localName.toLowerCase());
    if (!(target === element && privateElement) && !isPrivateElement(target)) {
      // Ancestor anchors must themselves be unique before adding the target path.
      const anchor = stableSelector(target, tag, root);
      if (anchor) return [anchor, ...segments].join(" > ");
    }
    const parent: Element | null = target.parentElement;
    const siblings = Array.from(parent?.children ?? root.children ?? []).filter(
      (sibling) => sibling.localName === target.localName,
    );
    const index = siblings.indexOf(target);
    segments.unshift(siblings.length > 1 && index >= 0 ? `${tag}:nth-of-type(${index + 1})` : tag);

    const selector = segments.join(" > ");
    if (!structuralFallback && isUniqueSelector(root, selector, element)) structuralFallback = selector;
    if (parent === (root as unknown as Element)) break;
    current = parent;
  }

  return structuralFallback ?? segments.join(" > ");
}

/** Builds a serializable CSS locator (with open shadow-root host path) for an element. */
export function createElementLocator(element: Element): ElementLocator {
  const privateElement = isPrivateElement(element);
  const shadowPath: string[] = [];
  let current: Element = element;
  let innermostSelector = "";

  for (let depth = 0; depth < 32; depth++) {
    const rootNode = typeof current.getRootNode === "function" ? current.getRootNode() : null;
    const isShadow = typeof ShadowRoot === "function" && rootNode instanceof ShadowRoot;
    const queryRoot: ParentNode = isShadow
      ? rootNode
      : (current.ownerDocument ?? (typeof document !== "undefined" ? document : (current as unknown as ParentNode)));
    const selector = buildSelectorWithinRoot(current, queryRoot, current === element && privateElement);

    if (depth === 0) {
      innermostSelector = selector;
    } else {
      shadowPath.unshift(selector);
    }

    if (!isShadow) break;
    current = rootNode.host;
  }

  return {
    selector: innermostSelector || escapeCssIdentifier(element.localName.toLowerCase()),
    ...(shadowPath.length > 0 ? { shadowPath } : {}),
    tagName: element.localName.toLowerCase().slice(0, 128),
    ...(!privateElement && element.id ? { id: element.id.slice(0, 256) } : {}),
  };
}

/** Resolves a serializable ElementLocator to a connected Element when unambiguous. */
export function resolveElementLocator(
  locator: ElementLocator,
  rootDocument: Document | undefined = typeof document !== "undefined" ? document : undefined,
): Element | null {
  if (!rootDocument || !locator.selector) return null;

  try {
    let root: ParentNode = rootDocument;
    if (locator.shadowPath) {
      for (const hostSelector of locator.shadowPath) {
        if (typeof root.querySelectorAll !== "function") return null;
        const hostMatches = root.querySelectorAll(hostSelector);
        if (hostMatches.length !== 1 || !hostMatches[0]?.shadowRoot) return null;
        root = hostMatches[0].shadowRoot;
      }
    }

    if (typeof root.querySelectorAll !== "function") return null;
    const matches = root.querySelectorAll(locator.selector);
    if (matches.length !== 1) return null;
    const candidate = matches[0];
    if (!candidate?.isConnected) return null;
    if (candidate.localName.toLowerCase() !== locator.tagName.toLowerCase()) return null;
    if (locator.id && candidate.id !== locator.id) return null;
    return candidate;
  } catch {
    return null;
  }
}

function isPrivateElementSafe(element: Element): boolean {
  if (typeof element.matches !== "function") return false;
  try {
    return isPrivateElement(element);
  } catch {
    return false;
  }
}

function normalizeTokenList(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

function matchesReferenceFingerprint(
  candidate: Element,
  reference: Pick<AnnotationElementReference, "locator" | "snapshot">,
): boolean {
  const { locator, snapshot } = reference;
  if (locator.id && candidate.id !== locator.id) return false;
  if (!snapshot) return true;

  if (snapshot.htmlTagName && candidate.localName.toLowerCase() !== snapshot.htmlTagName.toLowerCase()) {
    return false;
  }

  if (snapshot.id !== undefined) {
    if (candidate.id !== snapshot.id) return false;
  } else if (!locator.id && !isPrivateElementSafe(candidate) && candidate.id) {
    return false;
  }

  if (snapshot.cssClassName !== undefined && typeof candidate.getAttribute === "function") {
    const candidateClass = candidate.getAttribute("class");
    if (normalizeTokenList(candidateClass) !== normalizeTokenList(snapshot.cssClassName)) {
      return false;
    }
  }

  if (
    snapshot.textContent !== undefined &&
    !locator.id &&
    !snapshot.id &&
    !snapshot.cssClassName &&
    (candidate.children?.length ?? 0) === 0 &&
    typeof candidate.textContent === "string"
  ) {
    const candidateText = normalizeTokenList(candidate.textContent);
    const snapshotText = normalizeTokenList(snapshot.textContent);
    if (candidateText && snapshotText && candidateText !== snapshotText) {
      return false;
    }
  }

  return true;
}

/** Resolves a serialized annotation element reference (locator + optional snapshot fingerprint) without guessing. */
export function resolveElementReference(
  reference: Pick<AnnotationElementReference, "locator" | "snapshot">,
  rootDocument: Document | undefined = typeof document !== "undefined" ? document : undefined,
): Element | null {
  const candidate = resolveElementLocator(reference.locator, rootDocument);
  if (!candidate) return null;
  return matchesReferenceFingerprint(candidate, reference) ? candidate : null;
}

let nextRegistryEpoch = 0;

function createRegistryInstanceTag(): string {
  nextRegistryEpoch += 1;
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${globalThis.crypto.randomUUID().slice(0, 6)}-${nextRegistryEpoch.toString(36)}`;
  }
  return `${Date.now().toString(36)}-${nextRegistryEpoch.toString(36)}`;
}

function areLocatorsCompatible(bound: ElementLocator, target: ElementLocator): boolean {
  if (bound.tagName.toLowerCase() !== target.tagName.toLowerCase()) return false;
  if (bound.selector !== target.selector) return false;
  if ((bound.id ?? "") !== (target.id ?? "")) return false;
  const boundShadow = bound.shadowPath ?? [];
  const targetShadow = target.shadowPath ?? [];
  if (boundShadow.length !== targetShadow.length) return false;
  for (let index = 0; index < boundShadow.length; index++) {
    if (boundShadow[index] !== targetShadow[index]) return false;
  }
  return true;
}

/**
 * Tracks live DOM Elements via WeakRef so annotations and undo history never retain detached DOM nodes.
 */
export function createLiveElementRegistry(options: LiveElementRegistryOptions = {}): LiveElementRegistry {
  const supportsWeakRef = typeof WeakRef === "function";
  const supportsWeakMap = typeof WeakMap === "function";
  let elementToKey = supportsWeakMap ? new WeakMap<Element, string>() : null;
  const keyToElement = new Map<string, WeakRef<Element>>();
  const boundLocators = new Map<string, ElementLocator>();
  const detachedKeys = new Set<string>();
  const reservedKeys = new Set<string>();
  const instanceTag = createRegistryInstanceTag();
  let nextKey = 1;
  let disposed = false;

  function reserveKey(refKey: string) {
    if (!refKey) return;
    reservedKeys.add(refKey);
    const numericMatch = /^el-(?:[a-z0-9-]+-)?(\d+)$/.exec(refKey);
    if (numericMatch) {
      const numericSuffix = Number(numericMatch[1]);
      if (Number.isSafeInteger(numericSuffix) && numericSuffix >= nextKey) {
        nextKey = numericSuffix + 1;
      }
    }
  }

  function seedAnnotations(annotations: readonly Pick<AnnotationRecord, "elements">[]) {
    if (disposed) return;
    for (const annotation of annotations) {
      for (const element of annotation.elements) {
        reserveKey(element.refKey);
      }
    }
  }

  if (options.initialAnnotations) {
    seedAnnotations(options.initialAnnotations);
  }

  function isKeyInUse(key: string): boolean {
    return reservedKeys.has(key) || keyToElement.has(key) || detachedKeys.has(key) || boundLocators.has(key);
  }

  function allocateUniqueKey(): string {
    if (options.createKey) {
      for (let attempt = 0; attempt < 64; attempt++) {
        const candidate = options.createKey();
        if (candidate && !isKeyInUse(candidate)) {
          reserveKey(candidate);
          return candidate;
        }
      }
    }
    let candidate = `el-${instanceTag}-${nextKey++}`;
    while (isKeyInUse(candidate)) {
      candidate = `el-${instanceTag}-${nextKey++}`;
    }
    reserveKey(candidate);
    return candidate;
  }

  function markDetached(refKey: string) {
    keyToElement.delete(refKey);
    boundLocators.delete(refKey);
    if (detachedKeys.size >= MAX_DETACHED_KEY_CACHE) {
      const oldest = detachedKeys.values().next().value;
      if (oldest !== undefined) detachedKeys.delete(oldest);
    }
    detachedKeys.add(refKey);
  }

  function register(element: Element): string {
    if (disposed) {
      return allocateUniqueKey();
    }
    let key = elementToKey?.get(element);
    if (!key) {
      key = allocateUniqueKey();
      elementToKey?.set(element, key);
    } else {
      detachedKeys.delete(key);
      reserveKey(key);
    }
    if (supportsWeakRef) {
      keyToElement.set(key, new WeakRef(element));
    }
    return key;
  }

  function createElementReference(
    element: Element,
    options?: Pick<AnnotationElementReference, "snapshot" | "relativeRect" | "component">,
  ): AnnotationElementReference {
    const refKey = register(element);
    const label = describeElement(element);
    const locator = createElementLocator(element);
    if (!disposed) {
      boundLocators.set(refKey, cloneLocator(locator, false));
    }
    return {
      refKey,
      label,
      locator,
      ...(options?.component ? { component: options.component } : {}),
      ...(options?.snapshot ? { snapshot: options.snapshot } : {}),
      ...(options?.relativeRect ? { relativeRect: options.relativeRect } : {}),
    };
  }

  function resolve(reference: Pick<AnnotationElementReference, "refKey" | "locator" | "snapshot">): Element | null {
    if (disposed) return null;
    reserveKey(reference.refKey);
    if (detachedKeys.has(reference.refKey)) return null;

    if (supportsWeakRef && keyToElement.has(reference.refKey)) {
      const element = keyToElement.get(reference.refKey)?.deref();
      if (!element?.isConnected) {
        markDetached(reference.refKey);
        return null;
      }

      let boundLocator = boundLocators.get(reference.refKey);
      if (!boundLocator) {
        boundLocator = cloneLocator(createElementLocator(element), false);
        boundLocators.set(reference.refKey, boundLocator);
      }

      if (!areLocatorsCompatible(boundLocator, reference.locator)) {
        // Colliding external refKey: never hijack the element registered to this key or mark it detached.
        return resolveElementReference(reference);
      }

      const tagMatches = element.localName.toLowerCase() === reference.locator.tagName.toLowerCase();
      if (tagMatches && matchesReferenceFingerprint(element, reference)) {
        return element;
      }
      markDetached(reference.refKey);
      return null;
    }

    const located = resolveElementReference(reference);
    if (!located) return null;
    if (supportsWeakRef) {
      if (!elementToKey?.has(located)) {
        elementToKey?.set(located, reference.refKey);
      }
      keyToElement.set(reference.refKey, new WeakRef(located));
      boundLocators.set(reference.refKey, cloneLocator(reference.locator, false));
    }
    return located;
  }

  function resolveAll(
    references: readonly Pick<AnnotationElementReference, "refKey" | "locator" | "snapshot">[],
  ): Element[] {
    if (disposed) return [];
    const resolved: Element[] = [];
    for (const reference of references) {
      const element = resolve(reference);
      if (element) resolved.push(element);
    }
    return resolved;
  }

  function pruneDisconnected(): number {
    if (disposed) return 0;
    let pruned = 0;
    for (const [key, weakElement] of keyToElement) {
      const element = weakElement.deref();
      if (!element?.isConnected) {
        markDetached(key);
        pruned += 1;
      }
    }
    return pruned;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    elementToKey = supportsWeakMap ? new WeakMap<Element, string>() : null;
    keyToElement.clear();
    boundLocators.clear();
    detachedKeys.clear();
    reservedKeys.clear();
  }

  return {
    register,
    createElementReference,
    seedAnnotations,
    resolve,
    resolveAll,
    pruneDisconnected,
    isDisposed: () => disposed,
    dispose,
  };
}

/** Resolves live DOM targets for an annotation and reports per-member availability without retaining detached nodes. */
export function resolveAnnotationTargetState(
  annotation: Pick<AnnotationRecord, "elements">,
  registry: Pick<LiveElementRegistry, "resolve">,
): AnnotationTargetState {
  const resolvedElements: Element[] = [];
  const missingIndices: number[] = [];

  annotation.elements.forEach((reference, index) => {
    const element = registry.resolve(reference);
    if (element?.isConnected) {
      resolvedElements.push(element);
    } else {
      missingIndices.push(index);
    }
  });

  const totalCount = annotation.elements.length;
  const resolvedCount = resolvedElements.length;
  const status: AnnotationTargetStatus =
    resolvedCount === 0
      ? "unresolved"
      : resolvedCount === totalCount
        ? "resolved"
        : "partial";

  return {
    status,
    resolvedElements,
    resolvedCount,
    totalCount,
    missingIndices,
  };
}

function cloneSnapshot(snapshot: ElementSnapshot): ElementSnapshot {
  const cloned: ElementSnapshot = {
    htmlTagName: snapshot.htmlTagName,
    ...(snapshot.id !== undefined ? { id: snapshot.id } : {}),
    ...(snapshot.cssClassName !== undefined ? { cssClassName: snapshot.cssClassName } : {}),
    ...(snapshot.textContent !== undefined ? { textContent: snapshot.textContent } : {}),
    boundingRect: {
      x: snapshot.boundingRect.x,
      y: snapshot.boundingRect.y,
      width: snapshot.boundingRect.width,
      height: snapshot.boundingRect.height,
    },
    computedStyles: { ...snapshot.computedStyles },
  };
  Object.freeze(cloned.boundingRect);
  Object.freeze(cloned.computedStyles);
  return Object.freeze(cloned);
}

function cloneLocator(locator: ElementLocator, freeze: boolean): ElementLocator {
  const shadowPath = locator.shadowPath ? [...locator.shadowPath] : undefined;
  if (freeze && shadowPath) Object.freeze(shadowPath);
  const cloned: ElementLocator = {
    selector: locator.selector,
    ...(shadowPath && shadowPath.length > 0 ? { shadowPath } : {}),
    tagName: locator.tagName,
    ...(locator.id !== undefined ? { id: locator.id } : {}),
  };
  return freeze ? Object.freeze(cloned) : cloned;
}

function cloneRelativeRect(rect: RelativeSelectionRect, freeze: boolean): RelativeSelectionRect {
  const cloned: RelativeSelectionRect = {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  };
  return freeze ? Object.freeze(cloned) : cloned;
}

function cloneElementReference(
  reference: AnnotationElementReference,
  freeze: boolean,
): AnnotationElementReference {
  const snapshot = reference.snapshot
    ? freeze
      ? cloneSnapshot({
          ...reference.snapshot,
          boundingRect: reference.snapshot.boundingRect ?? { x: 0, y: 0, width: 0, height: 0 },
          computedStyles: reference.snapshot.computedStyles ?? {},
        })
      : {
          htmlTagName: reference.snapshot.htmlTagName,
          ...(reference.snapshot.id !== undefined ? { id: reference.snapshot.id } : {}),
          ...(reference.snapshot.cssClassName !== undefined ? { cssClassName: reference.snapshot.cssClassName } : {}),
          ...(reference.snapshot.textContent !== undefined ? { textContent: reference.snapshot.textContent } : {}),
          boundingRect: reference.snapshot.boundingRect
            ? { ...reference.snapshot.boundingRect }
            : { x: 0, y: 0, width: 0, height: 0 },
          computedStyles: reference.snapshot.computedStyles ? { ...reference.snapshot.computedStyles } : {},
        }
    : undefined;
  const component = reference.component && {
    ...(reference.component.name !== undefined ? { name: reference.component.name } : {}),
    ...(reference.component.sourceFile !== undefined ? { sourceFile: reference.component.sourceFile } : {}),
    ...(reference.component.sourceLine !== undefined ? { sourceLine: reference.component.sourceLine } : {}),
  };
  const cloned: AnnotationElementReference = {
    refKey: reference.refKey,
    label: reference.label,
    locator: cloneLocator(reference.locator, freeze),
    ...(component ? { component: freeze ? Object.freeze(component) : component } : {}),
    ...(snapshot ? { snapshot } : {}),
    ...(reference.relativeRect ? { relativeRect: cloneRelativeRect(reference.relativeRect, freeze) } : {}),
  };
  return freeze ? Object.freeze(cloned) : cloned;
}

function cloneAnnotationRecord(record: AnnotationRecord, freeze: boolean): AnnotationRecord {
  const elements = record.elements.map((element) => cloneElementReference(element, freeze));
  if (freeze) Object.freeze(elements);
  const screenshot = record.screenshot
    ? freeze
      ? Object.freeze({ status: record.screenshot.status })
      : { status: record.screenshot.status }
    : undefined;
  const cloned: AnnotationRecord = {
    id: record.id,
    number: record.number,
    kind: record.kind,
    comment: record.comment,
    ...(record.groupName !== undefined ? { groupName: record.groupName } : {}),
    ...(record.priority !== undefined ? { priority: record.priority } : {}),
    ...(record.hidden ? { hidden: true } : {}),
    ...(screenshot ? { screenshot } : {}),
    elements,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
  return freeze ? Object.freeze(cloned) : cloned;
}

function normalizeComment(comment: string): string {
  const trimmed = comment.trim();
  if (!trimmed) {
    throw new Error("Annotation comment cannot be empty.");
  }
  return trimmed;
}

function normalizeGroupName(groupName: string | undefined): string | undefined {
  const trimmed = groupName?.trim();
  return trimmed || undefined;
}

function validatePriority(priority: AnnotationPriority | undefined): AnnotationPriority | undefined {
  if (priority === undefined) return undefined;
  if (!annotationPriorities.includes(priority)) {
    throw new Error(`Invalid annotation priority: ${String(priority)}`);
  }
  return priority;
}

function validateHidden(hidden: unknown): boolean | undefined {
  if (hidden === undefined) return undefined;
  if (typeof hidden !== "boolean") {
    throw new Error("Invalid annotation hidden flag.");
  }
  return hidden ? true : undefined;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validateSerializedElementReference(value: unknown): AnnotationElementReference {
  if (!isPlainRecord(value)) throw new Error("Invalid annotation element reference.");
  if (typeof value.refKey !== "string" || !value.refKey) throw new Error("Invalid element refKey.");
  if (typeof value.label !== "string" || !value.label) throw new Error("Invalid element label.");
  if (value.component !== undefined && (
    !isPlainRecord(value.component) ||
    (value.component.name !== undefined && typeof value.component.name !== "string") ||
    (value.component.sourceFile !== undefined && typeof value.component.sourceFile !== "string") ||
    (value.component.sourceLine !== undefined && typeof value.component.sourceLine !== "number")
  )) throw new Error("Invalid annotation component metadata.");
  if (!isPlainRecord(value.locator)) throw new Error("Invalid element locator.");
  if (typeof value.locator.selector !== "string" || !value.locator.selector) {
    throw new Error("Invalid element locator selector.");
  }
  if (typeof value.locator.tagName !== "string" || !value.locator.tagName) {
    throw new Error("Invalid element locator tagName.");
  }
  if (
    value.locator.shadowPath !== undefined &&
    (!Array.isArray(value.locator.shadowPath) ||
      value.locator.shadowPath.some((entry) => typeof entry !== "string" || !entry))
  ) {
    throw new Error("Invalid element locator shadowPath.");
  }
  if (value.locator.id !== undefined && typeof value.locator.id !== "string") {
    throw new Error("Invalid element locator id.");
  }
  if (value.relativeRect !== undefined) {
    if (
      !isPlainRecord(value.relativeRect) ||
      !isFiniteNumber(value.relativeRect.x) ||
      !isFiniteNumber(value.relativeRect.y) ||
      !isFiniteNumber(value.relativeRect.width) ||
      !isFiniteNumber(value.relativeRect.height)
    ) {
      throw new Error("Invalid relative selection rect.");
    }
  }
  if (value.snapshot !== undefined) {
    if (
      !isPlainRecord(value.snapshot) ||
      typeof value.snapshot.htmlTagName !== "string" ||
      !value.snapshot.htmlTagName
    ) {
      throw new Error("Invalid element snapshot.");
    }
    if (
      value.snapshot.boundingRect !== undefined &&
      (!isPlainRecord(value.snapshot.boundingRect) ||
        !isFiniteNumber(value.snapshot.boundingRect.x) ||
        !isFiniteNumber(value.snapshot.boundingRect.y) ||
        !isFiniteNumber(value.snapshot.boundingRect.width) ||
        !isFiniteNumber(value.snapshot.boundingRect.height))
    ) {
      throw new Error("Invalid element snapshot boundingRect.");
    }
    if (value.snapshot.computedStyles !== undefined && !isPlainRecord(value.snapshot.computedStyles)) {
      throw new Error("Invalid element snapshot computedStyles.");
    }
  }
  return cloneElementReference(value as unknown as AnnotationElementReference, false);
}

/** Serializes annotations to a versioned JSON-safe payload without DOM references. */
export function serializeAnnotations(annotations: readonly AnnotationRecord[]): SerializedAnnotationStore {
  return {
    version: ANNOTATION_SCHEMA_VERSION,
    annotations: annotations.map((annotation) => cloneAnnotationRecord(annotation, false)),
  };
}

/** Validates and parses a serialized annotation store payload into immutable records. */
export function parseSerializedAnnotations(payload: unknown): SerializedAnnotationStore {
  if (!isPlainRecord(payload) || payload.version !== ANNOTATION_SCHEMA_VERSION || !Array.isArray(payload.annotations)) {
    throw new Error("Invalid serialized annotation payload.");
  }

  const seenIds = new Set<string>();
  const seenNumbers = new Set<number>();
  const records: AnnotationRecord[] = [];

  for (const item of payload.annotations) {
    if (!isPlainRecord(item)) throw new Error("Invalid annotation record.");
    if (typeof item.id !== "string" || !item.id) throw new Error("Invalid annotation id.");
    if (seenIds.has(item.id)) throw new Error(`Duplicate annotation id: ${item.id}`);
    seenIds.add(item.id);

    if (typeof item.number !== "number" || !Number.isInteger(item.number) || item.number < 1) {
      throw new Error("Invalid annotation number.");
    }
    if (seenNumbers.has(item.number)) throw new Error(`Duplicate annotation number: ${item.number}`);
    seenNumbers.add(item.number);

    if (item.kind !== "element" && item.kind !== "area") {
      throw new Error("Invalid annotation kind.");
    }
    if (typeof item.comment !== "string") throw new Error("Invalid annotation comment.");
    const comment = normalizeComment(item.comment);

    if (item.groupName !== undefined && typeof item.groupName !== "string") {
      throw new Error("Invalid annotation groupName.");
    }
    const groupName = normalizeGroupName(item.groupName);
    const priority = validatePriority(item.priority as AnnotationPriority | undefined);
    const hidden = validateHidden(item.hidden);

    if (!Array.isArray(item.elements) || item.elements.length === 0) {
      throw new Error("Annotation must reference at least one element.");
    }
    const elements = item.elements.map(validateSerializedElementReference);

    if (!isFiniteNumber(item.createdAt) || !isFiniteNumber(item.updatedAt)) {
      throw new Error("Invalid annotation timestamps.");
    }

    const screenshot =
      isPlainRecord(item.screenshot) && item.screenshot.status === "unavailable"
        ? ({ status: "unavailable" } as const)
        : undefined;

    records.push(
      cloneAnnotationRecord(
        {
          id: item.id,
          number: item.number,
          kind: item.kind,
          comment,
          ...(groupName !== undefined ? { groupName } : {}),
          ...(priority !== undefined ? { priority } : {}),
          ...(hidden ? { hidden } : {}),
          ...(screenshot ? { screenshot } : {}),
          elements,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        },
        true,
      ),
    );
  }

  return {
    version: ANNOTATION_SCHEMA_VERSION,
    annotations: Object.freeze(records),
  };
}

/** Creates an immutable, command-driven annotation store with undo/redo and bulk deletion. */
export function createAnnotationStore(options: AnnotationStoreOptions = {}): AnnotationStore {
  const maxHistory = Math.max(1, Math.floor(options.maxHistory ?? DEFAULT_MAX_ANNOTATION_HISTORY));
  const createId = options.createId ?? defaultCreateId;
  const now = options.now ?? (() => Date.now());

  let annotations: readonly AnnotationRecord[] = Object.freeze(
    (options.initialAnnotations ?? []).map((record) => cloneAnnotationRecord(record, true)),
  );
  const undoStack: AnnotationCommand[] = [];
  const redoStack: AnnotationCommand[] = [];
  const listeners = new Set<(annotations: readonly AnnotationRecord[]) => void>();

  function notify() {
    for (const listener of listeners) {
      listener(annotations);
    }
  }

  function nextMarkerNumber(): number {
    let highest = 0;
    for (const record of annotations) {
      if (record.number > highest) highest = record.number;
    }
    for (const command of undoStack) {
      for (const number of command.referencedNumbers()) {
        if (number > highest) highest = number;
      }
    }
    return highest + 1;
  }

  function pushCommand(command: AnnotationCommand) {
    command.execute();
    undoStack.push(command);
    if (undoStack.length > maxHistory) {
      undoStack.shift();
    }
    redoStack.length = 0;
    notify();
  }

  function add(input: CreateAnnotationInput): AnnotationRecord {
    if (!input.elements || input.elements.length === 0) {
      throw new Error("Annotation must reference at least one element.");
    }
    const comment = normalizeComment(input.comment);
    const groupName = normalizeGroupName(input.groupName);
    const priority = validatePriority(input.priority);
    const hidden = validateHidden(input.hidden);
    const timestamp = now();
    const record = cloneAnnotationRecord(
      {
        id: createId(),
        number: nextMarkerNumber(),
        kind: input.kind,
        comment,
        ...(groupName !== undefined ? { groupName } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(hidden ? { hidden } : {}),
        ...(input.screenshot ? { screenshot: input.screenshot } : {}),
        elements: input.elements,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      true,
    );

    let insertIndex = annotations.length;
    const command: AnnotationCommand = {
      type: "add",
      affectedIds: Object.freeze([record.id]),
      execute() {
        const index = Math.min(insertIndex, annotations.length);
        const next = annotations.slice();
        next.splice(index, 0, record);
        annotations = Object.freeze(next);
      },
      undo() {
        const currentIndex = annotations.findIndex((item) => item.id === record.id);
        if (currentIndex === -1) return;
        insertIndex = currentIndex;
        annotations = Object.freeze(annotations.filter((item) => item.id !== record.id));
      },
      referencedNumbers() {
        return [record.number];
      },
    };

    pushCommand(command);
    return record;
  }

  function update(id: string, patch: UpdateAnnotationPatch): AnnotationRecord | undefined {
    const index = annotations.findIndex((item) => item.id === id);
    if (index === -1) return undefined;

    const before = annotations[index];
    const hasComment = Object.hasOwn(patch, "comment");
    const hasGroupName = Object.hasOwn(patch, "groupName");
    const hasPriority = Object.hasOwn(patch, "priority");
    const hasHidden = Object.hasOwn(patch, "hidden");
    const hasScreenshot = Object.hasOwn(patch, "screenshot");

    const nextComment = hasComment && patch.comment !== undefined ? normalizeComment(patch.comment) : before.comment;
    const nextGroupName = hasGroupName ? normalizeGroupName(patch.groupName) : before.groupName;
    const nextPriority = hasPriority ? validatePriority(patch.priority) : before.priority;
    const nextHidden = hasHidden ? validateHidden(patch.hidden) : before.hidden;
    const nextScreenshot = hasScreenshot ? patch.screenshot : before.screenshot;

    const unchanged =
      nextComment === before.comment &&
      nextGroupName === before.groupName &&
      nextPriority === before.priority &&
      nextHidden === before.hidden &&
      nextScreenshot?.status === before.screenshot?.status;

    if (unchanged) return before;

    const after = cloneAnnotationRecord(
      {
        id: before.id,
        number: before.number,
        kind: before.kind,
        comment: nextComment,
        ...(nextGroupName !== undefined ? { groupName: nextGroupName } : {}),
        ...(nextPriority !== undefined ? { priority: nextPriority } : {}),
        ...(nextHidden ? { hidden: nextHidden } : {}),
        ...(nextScreenshot ? { screenshot: nextScreenshot } : {}),
        elements: before.elements,
        createdAt: before.createdAt,
        updatedAt: now(),
      },
      true,
    );

    const command: AnnotationCommand = {
      type: "update",
      affectedIds: Object.freeze([id]),
      execute() {
        annotations = Object.freeze(annotations.map((item) => (item.id === id ? after : item)));
      },
      undo() {
        annotations = Object.freeze(annotations.map((item) => (item.id === id ? before : item)));
      },
      referencedNumbers() {
        return [before.number];
      },
    };

    pushCommand(command);
    return after;
  }

  function showAll(): readonly AnnotationRecord[] {
    const timestamp = now();
    const updatedEntries = new Map<string, { before: AnnotationRecord; after: AnnotationRecord }>();

    for (const record of annotations) {
      if (!record.hidden) continue;
      const after = cloneAnnotationRecord(
        {
          id: record.id,
          number: record.number,
          kind: record.kind,
          comment: record.comment,
          ...(record.groupName !== undefined ? { groupName: record.groupName } : {}),
          ...(record.priority !== undefined ? { priority: record.priority } : {}),
          ...(record.screenshot ? { screenshot: record.screenshot } : {}),
          elements: record.elements,
          createdAt: record.createdAt,
          updatedAt: timestamp,
        },
        true,
      );
      updatedEntries.set(record.id, { before: record, after });
    }

    if (updatedEntries.size === 0) return [];

    const affectedIds = Object.freeze([...updatedEntries.keys()]);
    const affectedNumbers = Object.freeze([...updatedEntries.values()].map(({ before }) => before.number));

    const command: AnnotationCommand = {
      type: "update",
      affectedIds,
      execute() {
        annotations = Object.freeze(
          annotations.map((item) => updatedEntries.get(item.id)?.after ?? item),
        );
      },
      undo() {
        annotations = Object.freeze(
          annotations.map((item) => updatedEntries.get(item.id)?.before ?? item),
        );
      },
      referencedNumbers() {
        return affectedNumbers;
      },
    };

    pushCommand(command);
    return Object.freeze([...updatedEntries.values()].map(({ after }) => after));
  }

  function removeMany(ids: readonly string[]): readonly AnnotationRecord[] {
    if (ids.length === 0) return [];
    const targetIds = new Set(ids);
    const removedEntries: { index: number; record: AnnotationRecord }[] = [];

    annotations.forEach((record, index) => {
      if (targetIds.has(record.id)) {
        removedEntries.push({ index, record });
      }
    });

    if (removedEntries.length === 0) return [];

    const affectedIds = Object.freeze(removedEntries.map(({ record }) => record.id));
    const removedIdSet = new Set(affectedIds);

    const command: AnnotationCommand = {
      type: "delete",
      affectedIds,
      execute() {
        annotations = Object.freeze(annotations.filter((item) => !removedIdSet.has(item.id)));
      },
      undo() {
        const next = annotations.slice();
        for (const { index, record } of removedEntries) {
          const clampedIndex = Math.min(index, next.length);
          next.splice(clampedIndex, 0, record);
        }
        annotations = Object.freeze(next);
      },
      referencedNumbers() {
        return removedEntries.map(({ record }) => record.number);
      },
    };

    pushCommand(command);
    return Object.freeze(removedEntries.map(({ record }) => record));
  }

  function remove(id: string): boolean {
    return removeMany([id]).length > 0;
  }

  function clear(): readonly AnnotationRecord[] {
    if (annotations.length === 0) return [];
    return removeMany(annotations.map((item) => item.id));
  }

  function undo(): AnnotationCommandResult | null {
    const command = undoStack.pop();
    if (!command) return null;
    command.undo();
    redoStack.push(command);
    notify();
    return { type: command.type, affectedIds: command.affectedIds };
  }

  function redo(): AnnotationCommandResult | null {
    const command = redoStack.pop();
    if (!command) return null;
    command.execute();
    undoStack.push(command);
    notify();
    return { type: command.type, affectedIds: command.affectedIds };
  }

  return {
    getAnnotations: () => annotations,
    getAnnotation: (id) => annotations.find((item) => item.id === id),
    getCount: () => annotations.length,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    add,
    update,
    showAll,
    remove,
    removeMany,
    clear,
    undo,
    redo,
    serialize: () => serializeAnnotations(annotations),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
