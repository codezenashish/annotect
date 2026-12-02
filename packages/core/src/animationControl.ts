import { inspectionParent } from "./inspectionGeometry.js";
import { isInspectorUI } from "./inspectionTargets.js";

export type AnimationPauseScope = "page" | "selection";

export interface AnimationPauseControllerOptions {
  initialScope?: AnimationPauseScope;
  includeVideos?: boolean;
  onError?: (error: unknown) => void;
}

export interface AnimationPauseState {
  readonly paused: boolean;
  readonly scope: AnimationPauseScope;
  readonly includeVideos: boolean;
  readonly pausedAnimationCount: number;
  readonly pausedVideoCount: number;
}

export interface AnimationPauseController {
  getState(): AnimationPauseState;
  isPaused(): boolean;
  pause(): void;
  resume(): void;
  setPaused(paused: boolean): void;
  setScope(scope: AnimationPauseScope): void;
  setIncludeVideos(include: boolean): void;
  setSelectedTargets(targets: readonly Element[]): void;
  refresh(): void;
  subscribe(listener: (state: AnimationPauseState) => void): () => void;
  isDisposed(): boolean;
  dispose(): void;
}

function isElementLike(node: unknown): node is Element {
  if (typeof Element === "function") return node instanceof Element;
  return typeof node === "object" && node !== null && "localName" in node;
}

function getAnimationTarget(animation: Animation): Element | null {
  const effect = animation.effect;
  if (!effect || typeof effect !== "object" || !("target" in effect)) return null;
  const target = (effect as { target?: unknown }).target;
  return isElementLike(target) ? target : null;
}

function isWithinTargets(element: Element, targets: readonly Element[]): boolean {
  for (let current: Element | null = element; current; current = inspectionParent(current)) {
    if (targets.includes(current)) return true;
  }
  return false;
}

function isTargetInScope(
  target: Element,
  scope: AnimationPauseScope,
  selectedTargets: readonly Element[],
): boolean {
  if (isInspectorUI(target)) return false;
  if (scope === "page") return true;
  if (selectedTargets.length === 0) return false;
  return isWithinTargets(target, selectedTargets);
}

function isHostMutationRecord(record: MutationRecord): boolean {
  const { target } = record;
  const element = isElementLike(target)
    ? target
    : typeof ShadowRoot === "function" && target instanceof ShadowRoot
      ? target.host
      : target?.parentElement ?? null;
  return !element || !isInspectorUI(element);
}

function isVideoPlaying(video: HTMLVideoElement): boolean {
  return video.paused === false && video.ended !== true;
}

function collectShadowRootsFromTargets(targets: readonly Element[]): ShadowRoot[] {
  const roots = new Set<ShadowRoot>();
  const hasShadowRoot = typeof ShadowRoot === "function";
  for (const target of targets) {
    if (target.shadowRoot) roots.add(target.shadowRoot);
    if (hasShadowRoot) {
      const rootNode = target.getRootNode?.();
      if (rootNode instanceof ShadowRoot) roots.add(rootNode);
    }
  }
  return Array.from(roots);
}

function collectScopedAnimations(
  rootDocument: Document,
  scope: AnimationPauseScope,
  selectedTargets: readonly Element[],
): Animation[] {
  const collected = new Set<Animation>();
  if (typeof rootDocument.getAnimations === "function") {
    for (const animation of rootDocument.getAnimations()) {
      collected.add(animation);
    }
  }
  if (scope === "selection") {
    for (const shadowRoot of collectShadowRootsFromTargets(selectedTargets)) {
      if (typeof shadowRoot.getAnimations === "function") {
        for (const animation of shadowRoot.getAnimations()) {
          collected.add(animation);
        }
      }
    }
  }
  return Array.from(collected);
}

function collectScopedVideos(
  rootDocument: Document,
  scope: AnimationPauseScope,
  selectedTargets: readonly Element[],
): HTMLVideoElement[] {
  const collected = new Set<HTMLVideoElement>();
  if (scope === "page") {
    if (typeof rootDocument.querySelectorAll === "function") {
      for (const video of rootDocument.querySelectorAll("video")) {
        collected.add(video);
      }
    }
    return Array.from(collected);
  }

  for (const target of selectedTargets) {
    if (target.localName === "video") {
      collected.add(target as HTMLVideoElement);
    }
    if (typeof target.querySelectorAll === "function") {
      for (const video of target.querySelectorAll("video")) {
        collected.add(video as HTMLVideoElement);
      }
    }
    if (target.shadowRoot && typeof target.shadowRoot.querySelectorAll === "function") {
      for (const video of target.shadowRoot.querySelectorAll("video")) {
        collected.add(video as HTMLVideoElement);
      }
    }
  }
  return Array.from(collected);
}

/**
 * Controls pausing and resuming browser-managed WAAPI/CSS animations and optional playing videos
 * without per-frame document scans, restoring only playback state owned by Annotect.
 */
export function createAnimationPauseController(
  options: AnimationPauseControllerOptions = {},
): AnimationPauseController {
  let paused = false;
  let scope: AnimationPauseScope = options.initialScope ?? "page";
  let includeVideos = options.includeVideos ?? true;
  let selectedTargets: readonly Element[] = [];
  let disposed = false;

  const ownedAnimations = new Set<Animation>();
  const ownedVideos = new Set<HTMLVideoElement>();
  const listeners = new Set<(state: AnimationPauseState) => void>();

  let listenersAttached = false;
  let mutationObserver: MutationObserver | null = null;
  let scheduledToken: { cancelled: boolean } | null = null;

  let cachedState: AnimationPauseState = Object.freeze({
    paused,
    scope,
    includeVideos,
    pausedAnimationCount: 0,
    pausedVideoCount: 0,
  });

  function snapshotState(): AnimationPauseState {
    if (
      cachedState.paused === paused &&
      cachedState.scope === scope &&
      cachedState.includeVideos === includeVideos &&
      cachedState.pausedAnimationCount === ownedAnimations.size &&
      cachedState.pausedVideoCount === ownedVideos.size
    ) {
      return cachedState;
    }
    cachedState = Object.freeze({
      paused,
      scope,
      includeVideos,
      pausedAnimationCount: ownedAnimations.size,
      pausedVideoCount: ownedVideos.size,
    });
    return cachedState;
  }

  function notifyIfChanged(prev: AnimationPauseState) {
    const next = snapshotState();
    if (next === prev) return;
    for (const listener of listeners) {
      try {
        listener(next);
      } catch (error) {
        options.onError?.(error);
      }
    }
  }

  function safePlayAnimation(animation: Animation) {
    try {
      if (animation.playState === "paused") {
        animation.play();
      }
    } catch (error) {
      options.onError?.(error);
    }
  }

  function safePlayVideo(video: HTMLVideoElement) {
    try {
      if (video.isConnected !== false && video.paused === true && video.ended !== true) {
        const result = video.play?.();
        if (result && typeof (result as Promise<unknown>).catch === "function") {
          (result as Promise<unknown>).catch(() => {
            // Autoplay or media readiness rejections must not interrupt host interaction.
          });
        }
      }
    } catch (error) {
      options.onError?.(error);
    }
  }

  function cancelScheduledReconcile() {
    if (scheduledToken) {
      scheduledToken.cancelled = true;
      scheduledToken = null;
    }
  }

  function scheduleReconcile() {
    if (!paused || disposed || scheduledToken) return;
    const token = { cancelled: false };
    scheduledToken = token;
    queueMicrotask(() => {
      if (token.cancelled || disposed) return;
      scheduledToken = null;
      reconcile();
    });
  }

  const onLifecycleEvent = (event: Event) => {
    const target = (typeof event.composedPath === "function" ? event.composedPath()[0] : null) ?? event.target;
    if (isElementLike(target) && isInspectorUI(target)) return;
    scheduleReconcile();
  };

  function observeShadowRoots() {
    if (!mutationObserver || typeof ShadowRoot !== "function") return;
    for (const target of selectedTargets) {
      const rootNode = target.getRootNode?.();
      if (rootNode instanceof ShadowRoot) {
        try {
          mutationObserver.observe(rootNode, { childList: true, subtree: true, attributes: true });
        } catch {
          // Ignore unsupported shadow-root observation.
        }
      }
      if (target.shadowRoot) {
        try {
          mutationObserver.observe(target.shadowRoot, { childList: true, subtree: true, attributes: true });
        } catch {
          // Ignore unsupported shadow-root observation.
        }
      }
    }
  }

  function attachObservers() {
    if (listenersAttached || typeof document === "undefined") return;
    listenersAttached = true;

    document.addEventListener("animationstart", onLifecycleEvent, true);
    document.addEventListener("transitionstart", onLifecycleEvent, true);
    document.addEventListener("transitionrun", onLifecycleEvent, true);
    document.addEventListener("play", onLifecycleEvent, true);

    if (typeof MutationObserver === "function") {
      try {
        const root = document.body ?? document.documentElement;
        if (root) {
          mutationObserver = new MutationObserver((records) => {
            if (records.some(isHostMutationRecord)) {
              scheduleReconcile();
            }
          });
          mutationObserver.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
          });
          observeShadowRoots();
        }
      } catch {
        mutationObserver = null;
      }
    }
  }

  function detachObservers() {
    cancelScheduledReconcile();
    if (mutationObserver) {
      mutationObserver.disconnect();
      mutationObserver = null;
    }
    if (!listenersAttached || typeof document === "undefined") return;
    listenersAttached = false;

    document.removeEventListener("animationstart", onLifecycleEvent, true);
    document.removeEventListener("transitionstart", onLifecycleEvent, true);
    document.removeEventListener("transitionrun", onLifecycleEvent, true);
    document.removeEventListener("play", onLifecycleEvent, true);
  }

  function reconcile() {
    const prev = cachedState;

    if (!paused || disposed) {
      detachObservers();
      for (const animation of ownedAnimations) {
        safePlayAnimation(animation);
      }
      ownedAnimations.clear();

      for (const video of ownedVideos) {
        safePlayVideo(video);
      }
      ownedVideos.clear();

      notifyIfChanged(prev);
      return;
    }

    attachObservers();

    // Release owned animations that are no longer paused or moved out of scope.
    for (const animation of ownedAnimations) {
      if (animation.playState !== "paused") {
        ownedAnimations.delete(animation);
        continue;
      }
      const target = getAnimationTarget(animation);
      if (!target || target.isConnected === false || !isTargetInScope(target, scope, selectedTargets)) {
        safePlayAnimation(animation);
        ownedAnimations.delete(animation);
      }
    }

    // Release owned videos that are no longer eligible or paused by Annotect.
    for (const video of ownedVideos) {
      if (video.isConnected === false) {
        ownedVideos.delete(video);
        continue;
      }
      if (!includeVideos || !isTargetInScope(video, scope, selectedTargets)) {
        safePlayVideo(video);
        ownedVideos.delete(video);
        continue;
      }
      if (!video.paused) {
        ownedVideos.delete(video);
      }
    }

    if (typeof document !== "undefined") {
      try {
        for (const animation of collectScopedAnimations(document, scope, selectedTargets)) {
          if (ownedAnimations.has(animation) || animation.playState !== "running") continue;
          const target = getAnimationTarget(animation);
          if (!target || target.isConnected === false || !isTargetInScope(target, scope, selectedTargets)) continue;
          animation.pause();
          ownedAnimations.add(animation);
        }
      } catch (error) {
        options.onError?.(error);
      }

      if (includeVideos) {
        try {
          for (const video of collectScopedVideos(document, scope, selectedTargets)) {
            if (ownedVideos.has(video) || !isVideoPlaying(video)) continue;
            if (video.isConnected === false || !isTargetInScope(video, scope, selectedTargets)) continue;
            video.pause();
            ownedVideos.add(video);
          }
        } catch (error) {
          options.onError?.(error);
        }
      }
    }

    notifyIfChanged(prev);
  }

  function setPaused(nextPaused: boolean) {
    if (disposed || paused === nextPaused) return;
    paused = nextPaused;
    reconcile();
  }

  function setScope(nextScope: AnimationPauseScope) {
    if (disposed || scope === nextScope) return;
    scope = nextScope;
    reconcile();
  }

  function setIncludeVideos(nextInclude: boolean) {
    if (disposed || includeVideos === nextInclude) return;
    includeVideos = nextInclude;
    reconcile();
  }

  function setSelectedTargets(targets: readonly Element[]) {
    if (disposed) return;
    const connected = targets.filter((target) => target.isConnected !== false);
    if (
      connected.length === selectedTargets.length &&
      connected.every((target, index) => target === selectedTargets[index])
    ) {
      return;
    }
    selectedTargets = connected;
    if (paused && scope === "selection") {
      observeShadowRoots();
      reconcile();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    paused = false;
    selectedTargets = [];
    reconcile();
    listeners.clear();
  }

  return {
    getState: () => snapshotState(),
    isPaused: () => paused,
    pause: () => setPaused(true),
    resume: () => setPaused(false),
    setPaused,
    setScope,
    setIncludeVideos,
    setSelectedTargets,
    refresh: () => {
      if (!disposed) reconcile();
    },
    subscribe(listener) {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isDisposed: () => disposed,
    dispose,
  };
}
