import { inspectionParent } from "./inspectionGeometry.js";
import { isInspectorUI } from "./inspectionTargets.js";

export interface GeometrySubscription {
  updateTargets(targets: Iterable<Element>): void;
  dispose(): void;
}

export interface GeometryScheduler {
  schedule(): void;
  subscribe(callback: () => void, initialTargets?: Iterable<Element>): GeometrySubscription;
  dispose(): void;
}

export interface GeometrySchedulerOptions {
  onError?: (error: unknown) => void;
}

interface SubscriptionEntry {
  callback: () => void;
  targets: Set<Element>;
}

const mutationConfig: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  characterData: true,
};

function isShadowRootNode(node: unknown): node is ShadowRoot {
  return typeof ShadowRoot === "function" && node instanceof ShadowRoot;
}

function isElementNode(node: unknown): node is Element {
  return typeof Element === "function" && node instanceof Element;
}

function isInspectorEvent(event: Event): boolean {
  if (typeof event.composedPath === "function") {
    for (const node of event.composedPath()) {
      if (isElementNode(node) && node.hasAttribute("data-pageprobe-ui")) return true;
    }
    return false;
  }
  return isElementNode(event.target) && isInspectorUI(event.target);
}

function isHostMutation(record: MutationRecord): boolean {
  const { target } = record;
  const element = isElementNode(target)
    ? target
    : isShadowRootNode(target)
      ? target.host
      : target.parentElement;

  if (element && isInspectorUI(element)) return false;

  if (
    record.type === "childList" &&
    typeof document !== "undefined" &&
    (target === document.body || target === document.head || target === document.documentElement)
  ) {
    const added = Array.from(record.addedNodes ?? []);
    const removed = Array.from(record.removedNodes ?? []);
    const touched = [...added, ...removed];
    if (touched.length > 0 && touched.every((node) => isElementNode(node) && node.hasAttribute("data-pageprobe-ui"))) {
      return false;
    }
  }

  return true;
}

/**
 * Coalesces scroll, resize, observer, and layout-change notifications into a single
 * animation-frame pass without idle polling.
 */
export function createGeometryScheduler(options: GeometrySchedulerOptions = {}): GeometryScheduler {
  const entries = new Set<SubscriptionEntry>();
  const observedElements = new Set<Element>();
  const observedShadowRoots = new Map<ShadowRoot, MutationObserver | null>();

  let listenersActive = false;
  let pendingRaf: number | null = null;
  let pendingMicrotask: { cancelled: boolean } | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let documentMutationObserver: MutationObserver | null = null;

  const schedule = () => {
    if (entries.size === 0) return;
    if (pendingRaf !== null || pendingMicrotask !== null) return;

    if (typeof requestAnimationFrame === "function") {
      pendingRaf = requestAnimationFrame(flush);
    } else {
      const token = { cancelled: false };
      pendingMicrotask = token;
      queueMicrotask(() => {
        if (token.cancelled) return;
        flush();
      });
    }
  };

  const cancelPending = () => {
    if (pendingRaf !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(pendingRaf);
    }
    pendingRaf = null;
    if (pendingMicrotask) {
      pendingMicrotask.cancelled = true;
      pendingMicrotask = null;
    }
  };

  const flush = () => {
    pendingRaf = null;
    pendingMicrotask = null;
    if (entries.size === 0) return;

    for (const entry of Array.from(entries)) {
      if (!entries.has(entry)) continue;
      try {
        entry.callback();
      } catch (error) {
        options.onError?.(error);
      }
    }
  };

  const onWindowScroll = (event: Event) => {
    if (!isInspectorEvent(event)) schedule();
  };

  const onShadowScroll = (event: Event) => {
    if (!isInspectorEvent(event)) schedule();
  };

  const onAnimationOrTransition = (event: Event) => {
    if (!isInspectorEvent(event)) schedule();
  };

  const onViewportChange = () => {
    schedule();
  };

  const onMutations = (records: MutationRecord[]) => {
    if (records.some(isHostMutation)) schedule();
  };

  const createMutationObserver = (root: Node): MutationObserver | null => {
    if (typeof MutationObserver !== "function") return null;
    try {
      const observer = new MutationObserver(onMutations);
      observer.observe(root, mutationConfig);
      return observer;
    } catch {
      return null;
    }
  };

  const attachListeners = () => {
    if (listenersActive) return;
    listenersActive = true;

    if (typeof window !== "undefined") {
      window.addEventListener("scroll", onWindowScroll, { capture: true, passive: true });
      window.addEventListener("resize", onViewportChange, { passive: true });
      window.addEventListener("transitionend", onAnimationOrTransition, { capture: true, passive: true });
      window.addEventListener("animationend", onAnimationOrTransition, { capture: true, passive: true });
      window.visualViewport?.addEventListener("resize", onViewportChange);
      window.visualViewport?.addEventListener("scroll", onViewportChange);
    }

    if (typeof ResizeObserver === "function") {
      try {
        resizeObserver = new ResizeObserver((resizeEntries) => {
          if (resizeEntries.some((entry) => !isInspectorUI(entry.target))) {
            schedule();
          }
        });
      } catch {
        resizeObserver = null;
      }
    }

    if (typeof document !== "undefined") {
      const root = document.body ?? document.documentElement;
      if (root) documentMutationObserver = createMutationObserver(root);
    }
  };

  const teardownListeners = () => {
    if (!listenersActive) return;
    listenersActive = false;

    if (typeof window !== "undefined") {
      window.removeEventListener("scroll", onWindowScroll, true);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("transitionend", onAnimationOrTransition, true);
      window.removeEventListener("animationend", onAnimationOrTransition, true);
      window.visualViewport?.removeEventListener("resize", onViewportChange);
      window.visualViewport?.removeEventListener("scroll", onViewportChange);
    }

    resizeObserver?.disconnect();
    resizeObserver = null;
    observedElements.clear();

    documentMutationObserver?.disconnect();
    documentMutationObserver = null;

    for (const [root, observer] of observedShadowRoots) {
      root.removeEventListener("scroll", onShadowScroll, true);
      observer?.disconnect();
    }
    observedShadowRoots.clear();
  };

  const syncObserved = () => {
    if (entries.size === 0) {
      teardownListeners();
      return;
    }

    attachListeners();

    const nextElements = new Set<Element>();
    const nextShadowRoots = new Set<ShadowRoot>();

    if (typeof document !== "undefined") {
      if (document.documentElement) nextElements.add(document.documentElement);
      if (document.body) nextElements.add(document.body);
    }

    for (const entry of entries) {
      for (const target of entry.targets) {
        if (!target.isConnected) continue;
        for (let current: Element | null = target; current; current = inspectionParent(current)) {
          nextElements.add(current);
          const root = current.getRootNode?.();
          if (isShadowRootNode(root)) nextShadowRoots.add(root);
          if (typeof document !== "undefined" && current === document.documentElement) break;
        }
      }
    }

    if (resizeObserver) {
      if (typeof resizeObserver.unobserve === "function") {
        for (const existing of Array.from(observedElements)) {
          if (!nextElements.has(existing)) {
            try {
              resizeObserver.unobserve(existing);
            } catch {
              // Ignore unobserve errors on detached nodes.
            }
            observedElements.delete(existing);
          }
        }
        for (const element of nextElements) {
          if (!observedElements.has(element)) {
            try {
              resizeObserver.observe(element, { box: "border-box" });
              observedElements.add(element);
            } catch {
              // Ignore observe errors on non-observable targets.
            }
          }
        }
      } else {
        resizeObserver.disconnect();
        observedElements.clear();
        for (const element of nextElements) {
          try {
            resizeObserver.observe(element, { box: "border-box" });
            observedElements.add(element);
          } catch {
            // Ignore observe errors on non-observable targets.
          }
        }
      }
    }

    for (const [root, observer] of Array.from(observedShadowRoots)) {
      if (!nextShadowRoots.has(root)) {
        root.removeEventListener("scroll", onShadowScroll, true);
        observer?.disconnect();
        observedShadowRoots.delete(root);
      }
    }
    for (const root of nextShadowRoots) {
      if (!observedShadowRoots.has(root)) {
        root.addEventListener("scroll", onShadowScroll, { capture: true, passive: true });
        observedShadowRoots.set(root, createMutationObserver(root));
      }
    }
  };

  return {
    schedule,
    subscribe(callback: () => void, initialTargets?: Iterable<Element>): GeometrySubscription {
      const entry: SubscriptionEntry = {
        callback,
        targets: new Set(initialTargets),
      };
      entries.add(entry);
      syncObserved();
      return {
        updateTargets(targets: Iterable<Element>) {
          if (!entries.has(entry)) return;
          const next = new Set(targets);
          if (next.size === entry.targets.size && Array.from(next).every((target) => entry.targets.has(target))) {
            return;
          }
          entry.targets = next;
          syncObserved();
        },
        dispose() {
          if (!entries.delete(entry)) return;
          if (entries.size === 0) cancelPending();
          syncObserved();
        },
      };
    },
    dispose() {
      entries.clear();
      cancelPending();
      teardownListeners();
    },
  };
}
