import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  captureElementComponent,
  createAnimationPauseController,
  createAnnotationSessionPersistence,
  createAnnotationStore,
  createBridgeSnapshotSynchronizer,
  createElementSnapshot,
  createLiveElementRegistry,
  copyFeedbackToClipboard,
  describeElement,
  downloadFeedbackFile,
  exportFeedback,
  installConsoleErrorInterceptor,
  installFetchFailureInterceptor,
  isInspectorUI,
  navigateInspectionTarget,
  resolveAnnotationTargetState,
  resolveProjectId,
  type AnimationPauseController,
  type AnnotationRecord,
  type AnnotationSessionPersistence,
  type AnnotationStore,
  type AnnotationTargetState,
  type BridgeSnapshotSynchronizer,
  type BridgeSnapshotSyncOptions,
  type ComponentHierarchyAdapter,
  type DomHierarchyNode,
  type ElementSnapshot,
  type InspectionDirection,
  type LiveElementRegistry,
  type AnnotectBridge,
  type SessionPersistenceLoadResult,
  type StorageLike,
} from "@annotect/core";
import { HoverInspector } from "./HoverInspector.js";
import { AnnotationLayer, type AnnotationDraft } from "./AnnotationLayer.js";
import type { AnnotationPriority } from "./annotationTypes.js";
import { ExportFallbackDialog, type ExportFallbackState } from "./ExportFallbackDialog.js";
import { InspectToolbar } from "./InspectToolbar.js";
import type { SessionPersistenceStatus, UnresolvedAnnotationEntry } from "./SettingsPanel.js";
import { useInspectionSelection, type InspectionSelection } from "./inspectionSelection.js";
import { useProbeAppearance, type ProbePreferences } from "./annotectAppearance.js";
import {
  clearStoredPreferences,
  DEFAULT_PROBE_PREFERENCES,
  normalizePreferences,
  readStoredPreferences,
  saveStoredPreferences,
} from "./probePreferences.js";
import { GeometrySchedulerProvider } from "./geometrySchedulerContext.js";
import { InspectorErrorBoundary } from "./InspectorErrorBoundary.js";
import { createCleanupRegistry, readMediaQuery, reportFailure } from "./runtimeGuards.js";

export interface AnnotectPersistenceOptions {
  readonly enabled?: boolean;
  readonly projectId?: string;
  readonly sessionId?: string;
  readonly ttlMs?: number;
  readonly maxAnnotations?: number;
  readonly maxBytes?: number;
  readonly maxSessions?: number;
  readonly storage?: StorageLike | null;
  readonly sessionStorage?: StorageLike | null;
}

export interface AnnotectInspectorProps {
  children?: ReactNode;
  enabled?: boolean;
  projectKey?: string;
  bridge?: AnnotectBridge;
  bridgeControls?: ReactNode;
  diagnostics?: { consoleErrors?: boolean; fetchFailures?: boolean };
  persistence?: boolean | AnnotectPersistenceOptions;
  componentAdapter?: ComponentHierarchyAdapter;
  onGroupSnapshot?: (snapshots: ElementSnapshot[]) => void;
  onSnapshot?: (snapshot: ElementSnapshot) => void;
  onError?: (error: Error) => void;
}

interface PersistenceScopeConfig {
  readonly enabled: boolean;
  readonly projectId: string;
  readonly explicitSessionId: string | undefined;
  readonly storage: StorageLike | null | undefined;
  readonly sessionStorage: StorageLike | null | undefined;
  readonly ttlMs: number | undefined;
  readonly maxAnnotations: number | undefined;
  readonly maxBytes: number | undefined;
  readonly maxSessions: number | undefined;
}

interface SessionRuntimeState {
  readonly scope: PersistenceScopeConfig;
  readonly persistence: AnnotationSessionPersistence | null;
  readonly store: AnnotationStore;
  readonly initialLoad: SessionPersistenceLoadResult | null;
}

function readPersistenceScopeConfig(
  persistence: AnnotectInspectorProps["persistence"],
  projectKey: string | undefined,
): PersistenceScopeConfig {
  const options = typeof persistence === "object" ? persistence : undefined;
  const enabled = persistence !== false && options?.enabled !== false;
  return {
    enabled,
    projectId: resolveProjectId(options?.projectId ?? projectKey),
    explicitSessionId: options?.sessionId,
    storage: options?.storage,
    sessionStorage: options?.sessionStorage,
    ttlMs: options?.ttlMs,
    maxAnnotations: options?.maxAnnotations,
    maxBytes: options?.maxBytes,
    maxSessions: options?.maxSessions,
  };
}

function isSameProjectSessionScope(a: PersistenceScopeConfig, b: PersistenceScopeConfig): boolean {
  return (
    a.projectId === b.projectId &&
    a.explicitSessionId === b.explicitSessionId &&
    a.storage === b.storage &&
    a.sessionStorage === b.sessionStorage
  );
}

function isSamePersistenceConfig(a: PersistenceScopeConfig, b: PersistenceScopeConfig): boolean {
  return (
    isSameProjectSessionScope(a, b) &&
    a.enabled === b.enabled &&
    a.ttlMs === b.ttlMs &&
    a.maxAnnotations === b.maxAnnotations &&
    a.maxBytes === b.maxBytes &&
    a.maxSessions === b.maxSessions
  );
}

function createPersistenceForConfig(
  scope: PersistenceScopeConfig,
  persistence: AnnotectInspectorProps["persistence"],
  projectKey: string | undefined,
): AnnotationSessionPersistence | null {
  if (!scope.enabled) return null;
  const options = typeof persistence === "object" ? persistence : undefined;
  const hasExplicitStorage = options?.storage !== undefined;
  if (typeof window === "undefined" && !hasExplicitStorage) return null;
  const fallbackProjectId = options?.projectId ?? projectKey;
  const effectiveOptions =
    options?.projectId !== undefined || fallbackProjectId === undefined
      ? options
      : { ...options, projectId: fallbackProjectId };
  return createAnnotationSessionPersistence(effectiveOptions);
}

function loadErrorStateFromResult(initialLoad: SessionPersistenceLoadResult | null): {
  persistenceError: string | null;
  storageUnavailable: boolean;
} {
  return {
    persistenceError:
      initialLoad && (initialLoad.status === "corrupt" || initialLoad.status === "incompatible")
        ? (initialLoad.reason ?? null)
        : null,
    storageUnavailable: initialLoad?.status === "unavailable",
  };
}

function createSessionRuntimeState(
  scope: PersistenceScopeConfig,
  persistenceProp: AnnotectInspectorProps["persistence"],
  projectKey: string | undefined,
): SessionRuntimeState {
  const sessionPersistence = createPersistenceForConfig(scope, persistenceProp, projectKey);
  const initialLoad = sessionPersistence?.load() ?? null;
  const store = createAnnotationStore({
    initialAnnotations: initialLoad?.status === "restored" ? initialLoad.annotations : undefined,
  });
  return {
    scope,
    persistence: sessionPersistence,
    store,
    initialLoad,
  };
}

function findLatestAnnotationSnapshot(annotations: readonly AnnotationRecord[]): ElementSnapshot | null {
  for (let index = annotations.length - 1; index >= 0; index--) {
    const snapshot = annotations[index].elements.find((element) => element.snapshot)?.snapshot;
    if (snapshot) return snapshot;
  }
  return null;
}

export function AnnotectInspector({ children, enabled = false, ...options }: AnnotectInspectorProps) {
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  return (
    <>
      {children}
      {enabled && hasMounted && (
        <InspectorErrorBoundary onError={options.onError}>
          <ActiveInspector {...options} />
        </InspectorErrorBoundary>
      )}
    </>
  );
}

function ActiveInspector({
  projectKey, bridge, bridgeControls, diagnostics, persistence = true, componentAdapter, onSnapshot, onGroupSnapshot, onError,
}: Omit<AnnotectInspectorProps, "children" | "enabled">) {
  const effectiveProjectKey = projectKey ?? (typeof persistence === "object" ? persistence.projectId : undefined);
  const [isInspecting, setIsInspecting] = useState(false);
  const [outlinesVisible, setOutlinesVisible] = useState(true);
  const [keyboardTarget, setKeyboardTarget] = useState<Element | null>(null);
  const pointerTarget = useRef<Element | null>(null);
  const clearKeyboardTarget = useCallback(() => setKeyboardTarget(null), []);
  const [preferences, setPreferences] = useState<ProbePreferences>(() => ({ ...DEFAULT_PROBE_PREFERENCES }));
  useLayoutEffect(() => {
    setPreferences(readStoredPreferences(effectiveProjectKey));
  }, [effectiveProjectKey]);

  const handlePreferencesChange = useCallback((next: ProbePreferences) => {
    const normalized = normalizePreferences(next);
    setPreferences(normalized);
    saveStoredPreferences(normalized, effectiveProjectKey);
  }, [effectiveProjectKey]);

  const handleResetPreferences = useCallback(() => {
    clearStoredPreferences(effectiveProjectKey);
    setPreferences({ ...DEFAULT_PROBE_PREFERENCES });
  }, [effectiveProjectKey]);

  const appearance = useProbeAppearance(preferences);
  const latestOnError = useRef(onError);
  useEffect(() => { latestOnError.current = onError; }, [onError]);
  const latestOnSnapshot = useRef(onSnapshot);
  useEffect(() => { latestOnSnapshot.current = onSnapshot; }, [onSnapshot]);
  const latestPreferences = useRef(preferences);
  useEffect(() => { latestPreferences.current = preferences; }, [preferences]);

  const [sessionState, setSessionState] = useState<SessionRuntimeState>(() =>
    createSessionRuntimeState(readPersistenceScopeConfig(persistence, projectKey), persistence, projectKey),
  );
  const sessionPersistence = sessionState.persistence;
  const store = sessionState.store;
  const latestStore = useRef(store);
  useEffect(() => { latestStore.current = store; }, [store]);

  const [liveElements, setLiveElements] = useState<LiveElementRegistry>(() =>
    createLiveElementRegistry({ initialAnnotations: sessionState.store.getAnnotations() }),
  );
  const createController = useCallback(
    () =>
      createAnimationPauseController({
        initialScope: latestPreferences.current.animationScope ?? "page",
        includeVideos: latestPreferences.current.pauseVideos ?? true,
        onError: (cause) => reportFailure(latestOnError.current, cause),
      }),
    [],
  );
  const [animationController, setAnimationController] = useState<AnimationPauseController>(createController);

  useEffect(() => {
    if (liveElements.isDisposed()) {
      setLiveElements(createLiveElementRegistry({ initialAnnotations: store.getAnnotations() }));
      return;
    }
    return () => liveElements.dispose();
  }, [liveElements, store]);

  useEffect(() => {
    if (animationController.isDisposed()) {
      setAnimationController(createController());
      return;
    }
    return () => animationController.dispose();
  }, [animationController, createController]);

  const annotations = useSyncExternalStore(store.subscribe, store.getAnnotations, store.getAnnotations);
  const hiddenAnnotationCount = annotations.filter((annotation) => annotation.hidden).length;
  const animationState = useSyncExternalStore(
    animationController.subscribe,
    animationController.getState,
    animationController.getState,
  );
  const [persistenceError, setPersistenceError] = useState<string | null>(
    () => loadErrorStateFromResult(sessionState.initialLoad).persistenceError,
  );
  const [storageUnavailable, setStorageUnavailable] = useState<boolean>(
    () => loadErrorStateFromResult(sessionState.initialLoad).storageUnavailable,
  );
  const lastReportedStorageError = useRef<string | null>(null);
  const [resolutionRevision, setResolutionRevision] = useState(0);
  const [draft, setDraft] = useState<AnnotationDraft | null>(null);
  const [highlightedAnnotationId, setHighlightedAnnotationId] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "fallback">("idle");
  const [copyingAnnotation, setCopyingAnnotation] = useState<{ id: string; status: "copying" | "copied" } | null>(null);
  const [fallbackExport, setFallbackExport] = useState<ExportFallbackState | null>(null);
  const copyRequestId = useRef(0);
  const copyResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (copyResetTimer.current) clearTimeout(copyResetTimer.current);
    };
  }, []);
  const nextDraftSession = useRef(1);
  const synchronizerRef = useRef<BridgeSnapshotSynchronizer | null>(null);
  useEffect(() => {
    if (!bridge) {
      synchronizerRef.current = null;
      return;
    }
    const synchronizer = createBridgeSnapshotSynchronizer(bridge, (error) => {
      reportFailure(latestOnError.current, error);
    });
    synchronizerRef.current = synchronizer;
    const initialSnapshot = findLatestAnnotationSnapshot(latestStore.current.getAnnotations());
    if (initialSnapshot) {
      synchronizer.sync(initialSnapshot, { force: true });
    }
    return () => {
      synchronizer.dispose();
      if (synchronizerRef.current === synchronizer) {
        synchronizerRef.current = null;
      }
    };
  }, [bridge]);

  useEffect(() => {
    animationController.setScope(preferences.animationScope ?? "page");
    animationController.setIncludeVideos(preferences.pauseVideos ?? true);
  }, [animationController, preferences.animationScope, preferences.pauseVideos]);

  useEffect(() => {
    let selectedTargets: Element[] = [];
    if (draft?.annotationId !== undefined) {
      const editing = annotations.find(({ id }) => id === draft.annotationId);
      if (editing) selectedTargets = liveElements.resolveAll(editing.elements);
    } else if (draft?.selection) {
      selectedTargets = draft.selection.targets.filter((target) => target.isConnected);
    } else if (keyboardTarget?.isConnected) {
      selectedTargets = [keyboardTarget];
    }
    animationController.setSelectedTargets(selectedTargets);
  }, [animationController, annotations, draft, keyboardTarget, liveElements]);

  const hiddenTargets = new Set<Element>();
  if (isInspecting) {
    if (outlinesVisible) {
      for (const annotation of annotations) {
        if (annotation.hidden) continue;
        for (const target of liveElements.resolveAll(annotation.elements)) {
          hiddenTargets.add(target);
        }
      }
    }
    for (const target of draft?.selection?.targets ?? []) {
      if (target.isConnected) hiddenTargets.add(target);
    }
  }

  function openAnnotation(annotation: AnnotationRecord) {
    const session = nextDraftSession.current++;
    setHighlightedAnnotationId(annotation.id);
    setDraft({ annotationId: annotation.id, session });
  }

  const handleJumpToAnnotation = useCallback((annotation: AnnotationRecord) => {
    const state = resolveAnnotationTargetState(annotation, liveElements);
    if (state.resolvedCount === 0) {
      setHighlightedAnnotationId(null);
      return;
    }
    const target = state.resolvedElements[0];
    const reducedMotion = readMediaQuery("(prefers-reduced-motion: reduce)")?.matches ?? false;
    target.scrollIntoView?.({
      block: "center",
      inline: "center",
      behavior: reducedMotion ? "instant" : "smooth",
    });
    setIsInspecting(true);
    setKeyboardTarget(target);
    setHighlightedAnnotationId(annotation.id);
    setDraft(null);
  }, [liveElements]);

  const handleEditFromPanel = useCallback((annotation: AnnotationRecord) => {
    setIsInspecting(true);
    setHighlightedAnnotationId(annotation.id);
    const session = nextDraftSession.current++;
    setDraft({ annotationId: annotation.id, session });
  }, []);

  const handleSelectHierarchyNode = useCallback((
    node: Pick<DomHierarchyNode, "refKey" | "locator">,
    currentComment: string,
    hierarchyExpanded: boolean,
  ) => {
    const target = liveElements.resolve(node);
    if (!target?.isConnected || isInspectorUI(target)) return;
    const existing = annotations.find((annotation) =>
      annotation.kind === "element" &&
      liveElements.resolve(annotation.elements[0]) === target);
    const session = nextDraftSession.current++;
    setKeyboardTarget(target);
    setHighlightedAnnotationId(existing ? existing.id : null);
    setDraft((current) => ({
      selection: { kind: "element", targets: [target] },
      annotationId: existing ? existing.id : undefined,
      session,
      initialComment: existing ? undefined : (current?.annotationId === undefined ? currentComment : undefined),
      keepHierarchyOpen: hierarchyExpanded,
    }));
  }, [annotations, liveElements]);

  const select = useCallback((selection: InspectionSelection) => {
    const existing = selection.kind === "element"
      ? annotations.find((annotation) =>
          annotation.kind === "element" &&
          liveElements.resolve(annotation.elements[0]) === selection.targets[0])
      : undefined;
    const session = nextDraftSession.current++;
    setDraft({ selection, annotationId: existing ? existing.id : undefined, session });
  }, [annotations, liveElements]);

  const marquee = useInspectionSelection(isInspecting, select);

  function navigate(direction: InspectionDirection) {
    const target = navigateInspectionTarget(keyboardTarget ?? pointerTarget.current, direction);
    if (!target) return;
    target.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "instant" });
    setKeyboardTarget(target);
  }

  function selectWithKeyboard() {
    const target = navigateInspectionTarget(keyboardTarget ?? pointerTarget.current);
    if (target) select({ kind: "element", targets: [target] });
  }

  const syncBridgeSnapshot = useCallback((
    previous: readonly AnnotationRecord[],
    next: readonly AnnotationRecord[],
    options?: BridgeSnapshotSyncOptions,
  ) => {
    const synchronizer = synchronizerRef.current;
    if (!synchronizer) return;
    const hadSnapshot = findLatestAnnotationSnapshot(previous) !== null;
    const nextLatest = findLatestAnnotationSnapshot(next);
    synchronizer.sync(nextLatest, {
      ...options,
      clearWhenEmpty: options?.clearWhenEmpty ?? (previous.length > 0 || hadSnapshot),
    });
  }, []);

  const handleUndo = useCallback(() => {
    const previous = store.getAnnotations();
    if (!store.undo()) return;
    setDraft(null);
    setHighlightedAnnotationId(null);
    syncBridgeSnapshot(previous, store.getAnnotations(), { clearWhenEmpty: true });
  }, [store, syncBridgeSnapshot]);

  const handleRedo = useCallback(() => {
    const previous = store.getAnnotations();
    if (!store.redo()) return;
    setDraft(null);
    setHighlightedAnnotationId(null);
    syncBridgeSnapshot(previous, store.getAnnotations(), { clearWhenEmpty: true });
  }, [store, syncBridgeSnapshot]);

  const handleClear = useCallback((ids: readonly string[]) => {
    const previous = store.getAnnotations();
    const removed = store.removeMany(ids);
    if (removed.length === 0) return;
    setDraft(null);
    setHighlightedAnnotationId((current) => (current && ids.includes(current) ? null : current));
    if (keyboardTarget && removed.some(({ elements }) =>
      elements.some((element) => liveElements.resolve(element) === keyboardTarget))) {
      setKeyboardTarget(null);
    }
    copyRequestId.current++;
    if (copyResetTimer.current) {
      clearTimeout(copyResetTimer.current);
      copyResetTimer.current = null;
    }
    setFallbackExport(null);
    setCopyState("idle");
    setCopyingAnnotation(null);
    syncBridgeSnapshot(previous, store.getAnnotations(), { clearWhenEmpty: true });
  }, [keyboardTarget, liveElements, store, syncBridgeSnapshot]);

  const handleCopyExport = useCallback(async (annotationId?: string) => {
    const exported = exportFeedback(store.getAnnotations(), {
      annotationId,
      format: preferences.exportFormat ?? "markdown",
      template: preferences.exportTemplate,
      detail: preferences.exportDetail,
    });
    if (exported.document.totalAnnotations === 0) return;

    const requestId = ++copyRequestId.current;
    if (copyResetTimer.current) {
      clearTimeout(copyResetTimer.current);
      copyResetTimer.current = null;
    }

    if (annotationId !== undefined) {
      setCopyingAnnotation({ id: annotationId, status: "copying" });
    } else {
      setCopyState("copying");
    }

    const clipboardResult = await copyFeedbackToClipboard(exported.content);
    if (!mounted.current || requestId !== copyRequestId.current) return;

    if (clipboardResult.ok) {
      if (annotationId !== undefined) {
        setCopyingAnnotation({ id: annotationId, status: "copied" });
      } else {
        setCopyState("copied");
      }
      copyResetTimer.current = setTimeout(() => {
        if (!mounted.current || requestId !== copyRequestId.current) return;
        setCopyState("idle");
        setCopyingAnnotation(null);
      }, 2000);
      return;
    }

    if (annotationId !== undefined) {
      setCopyingAnnotation(null);
    } else {
      setCopyState("fallback");
    }
    setFallbackExport({
      content: exported.content,
      format: exported.format,
      reason: clipboardResult.reason,
      scope: exported.document.scope,
      annotationNumber: exported.document.annotations[0]?.number,
    });
  }, [preferences.exportDetail, preferences.exportFormat, preferences.exportTemplate, store]);

  const handleDownloadExport = useCallback((annotationId?: string) => {
    const exported = exportFeedback(store.getAnnotations(), {
      annotationId,
      format: preferences.exportFormat ?? "markdown",
      template: preferences.exportTemplate,
      detail: preferences.exportDetail,
    });
    if (exported.document.totalAnnotations === 0) return;
    const downloadResult = downloadFeedbackFile(exported.content, {
      format: exported.format,
      scope: exported.document.scope,
      annotationNumber: exported.document.annotations[0]?.number,
    });
    if (!downloadResult.ok) {
      reportFailure(latestOnError.current, new Error(downloadResult.reason));
    }
  }, [preferences.exportDetail, preferences.exportFormat, preferences.exportTemplate, store]);

  function saveAnnotation(comment: string, groupName?: string, priority?: AnnotationPriority) {
    if (!draft) return;
    const currentDraft = draft;
    setDraft(null);

    if (currentDraft.annotationId !== undefined) {
      const previous = store.getAnnotations();
      if (store.update(currentDraft.annotationId, { comment, groupName, priority })) {
        syncBridgeSnapshot(previous, store.getAnnotations(), { force: true });
      }
      return;
    }

    const { selection } = currentDraft;
    if (!selection) return;
    const elements = selection.targets.map((target, index) => {
      let snapshot: ElementSnapshot | undefined;
      try {
        if (target.isConnected) snapshot = createElementSnapshot(target);
      } catch (error) {
        reportFailure(onError, error);
      }
      const relativeRect = selection.kind === "area" ? selection.relativeRects[index] : undefined;
      const component = target.isConnected ? captureElementComponent(target, componentAdapter) : undefined;
      return liveElements.createElementReference(target, { snapshot, relativeRect, component });
    });

    const previous = store.getAnnotations();
    store.add({
      kind: selection.kind,
      comment,
      groupName,
      priority,
      elements,
    });
    const nextAnnotations = store.getAnnotations();

    if (selection.kind === "area") {
      syncBridgeSnapshot(previous, nextAnnotations, { force: true, clearWhenEmpty: true });
      const snapshots = elements.flatMap(({ snapshot }) => snapshot ? [snapshot] : []);
      try {
        onGroupSnapshot?.(snapshots);
      } catch (error) {
        reportFailure(onError, error);
      }
      return;
    }

    const [{ snapshot }] = elements;
    if (bridge) {
      syncBridgeSnapshot(previous, nextAnnotations, {
        force: Boolean(snapshot),
        clearWhenEmpty: true,
        onSuccess: snapshot && latestOnSnapshot.current
          ? () => latestOnSnapshot.current?.(snapshot)
          : undefined,
      });
      return;
    }

    if (snapshot && onSnapshot) {
      try {
        onSnapshot(snapshot);
      } catch (error) {
        reportFailure(onError, error);
      }
    }
  }

  const consoleErrors = diagnostics?.consoleErrors;
  const fetchFailures = diagnostics?.fetchFailures;
  useEffect(() => {
    if (!bridge) return;
    const cleanup = createCleanupRegistry((error) => latestOnError.current?.(error));
    if (consoleErrors) cleanup.add(() => installConsoleErrorInterceptor(bridge));
    if (fetchFailures) cleanup.add(() => installFetchFailureInterceptor(bridge));
    return cleanup.dispose;
  }, [bridge, consoleErrors, fetchFailures]);

  useEffect(() => {
    const nextScope = readPersistenceScopeConfig(persistence, projectKey);
    if (isSamePersistenceConfig(sessionState.scope, nextScope)) {
      return;
    }

    const scopeChanged = !isSameProjectSessionScope(sessionState.scope, nextScope);
    const turnedOn = !sessionState.scope.enabled && nextScope.enabled;

    if (scopeChanged) {
      const previousAnnotations = sessionState.store.getAnnotations();
      const nextState = createSessionRuntimeState(nextScope, persistence, projectKey);
      const nextErrorState = loadErrorStateFromResult(nextState.initialLoad);
      setSessionState(nextState);
      setLiveElements(createLiveElementRegistry({ initialAnnotations: nextState.store.getAnnotations() }));
      setPersistenceError(nextErrorState.persistenceError);
      setStorageUnavailable(nextErrorState.storageUnavailable);
      lastReportedStorageError.current = null;
      setDraft(null);
      setHighlightedAnnotationId(null);
      setFallbackExport(null);
      setCopyState("idle");
      setCopyingAnnotation(null);
      setKeyboardTarget(null);
      pointerTarget.current = null;
      syncBridgeSnapshot(previousAnnotations, nextState.store.getAnnotations(), { clearWhenEmpty: true, force: true });
      return;
    }

    if (!nextScope.enabled) {
      setSessionState((current) => ({
        ...current,
        scope: nextScope,
        persistence: null,
        initialLoad: null,
      }));
      setPersistenceError(null);
      setStorageUnavailable(false);
      lastReportedStorageError.current = null;
      return;
    }

    const nextPersistence = createPersistenceForConfig(nextScope, persistence, projectKey);
    if (turnedOn) {
      const previousAnnotations = sessionState.store.getAnnotations();
      const nextLoad = nextPersistence?.load() ?? null;
      const nextErrorState = loadErrorStateFromResult(nextLoad);
      if (nextLoad?.status === "restored") {
        const nextStore = createAnnotationStore({ initialAnnotations: nextLoad.annotations });
        setSessionState({
          scope: nextScope,
          persistence: nextPersistence,
          store: nextStore,
          initialLoad: nextLoad,
        });
        setLiveElements(createLiveElementRegistry({ initialAnnotations: nextStore.getAnnotations() }));
        setDraft(null);
        setHighlightedAnnotationId(null);
        syncBridgeSnapshot(previousAnnotations, nextStore.getAnnotations(), { clearWhenEmpty: true });
      } else {
        setSessionState((current) => ({
          ...current,
          scope: nextScope,
          persistence: nextPersistence,
          initialLoad: nextLoad,
        }));
      }
      setPersistenceError(nextErrorState.persistenceError);
      setStorageUnavailable(nextErrorState.storageUnavailable);
      lastReportedStorageError.current = null;
      return;
    }

    setSessionState((current) => ({
      ...current,
      scope: nextScope,
      persistence: nextPersistence,
    }));
  }, [persistence, projectKey, sessionState, syncBridgeSnapshot]);

  useEffect(() => {
    if (!sessionPersistence) return;
    return store.subscribe((nextAnnotations) => {
      const result = sessionPersistence.save(nextAnnotations);
      if (result.ok) {
        setStorageUnavailable(false);
        setPersistenceError(null);
        lastReportedStorageError.current = null;
        return;
      }
      if (result.quotaExceeded) {
        setStorageUnavailable(false);
        setPersistenceError(result.reason);
      } else {
        setStorageUnavailable(true);
        setPersistenceError(result.reason);
      }
      if (lastReportedStorageError.current !== result.reason) {
        lastReportedStorageError.current = result.reason;
        reportFailure(latestOnError.current, new Error(result.reason));
      }
    });
  }, [sessionPersistence, store]);

  const handleDetachedTargets = useCallback(() => {
    setResolutionRevision((revision) => revision + 1);
  }, []);

  const resolutionById = useMemo(() => {
    const map = new Map<string, AnnotationTargetState>();
    for (const annotation of annotations) {
      map.set(annotation.id, resolveAnnotationTargetState(annotation, liveElements));
    }
    return map;
  }, [annotations, liveElements, resolutionRevision]);

  const unresolvedAnnotations = useMemo<readonly UnresolvedAnnotationEntry[]>(() => {
    const entries: UnresolvedAnnotationEntry[] = [];
    for (const annotation of annotations) {
      const state = resolutionById.get(annotation.id);
      if (state && state.status !== "resolved") {
        entries.push({ annotation, state });
      }
    }
    return entries;
  }, [annotations, resolutionById]);

  const persistenceEnabled = sessionState.scope.enabled;
  const sessionStatus = useMemo<SessionPersistenceStatus>(() => {
    if (!persistenceEnabled) {
      return {
        enabled: false,
        projectId: sessionState.scope.projectId,
        sessionId: "disabled",
        storageStatus: "disabled",
      };
    }
    if (!sessionPersistence || storageUnavailable) {
      return {
        enabled: true,
        projectId: sessionPersistence?.projectId ?? sessionState.scope.projectId,
        sessionId: sessionPersistence?.sessionId ?? "default",
        storageStatus: "unavailable",
        ...(persistenceError ? { errorMessage: persistenceError } : {}),
      };
    }
    return {
      enabled: true,
      projectId: sessionPersistence.projectId,
      sessionId: sessionPersistence.sessionId,
      storageStatus: persistenceError ? "error" : "ready",
      ...(persistenceError ? { errorMessage: persistenceError } : {}),
    };
  }, [persistenceEnabled, persistenceError, sessionPersistence, sessionState.scope.projectId, storageUnavailable]);

  const handleOpenFromSettings = useCallback((annotation: AnnotationRecord) => {
    setIsInspecting(true);
    setHighlightedAnnotationId(annotation.id);
    openAnnotation(annotation);
  }, []);

  const handleDeleteSession = useCallback(() => {
    const previous = store.getAnnotations();
    sessionPersistence?.clear();
    if (previous.length > 0) {
      store.clear();
      syncBridgeSnapshot(previous, store.getAnnotations(), { clearWhenEmpty: true });
    }
    setDraft(null);
    setHighlightedAnnotationId(null);
    setFallbackExport(null);
    setCopyState("idle");
    setCopyingAnnotation(null);
    setPersistenceError(null);
    lastReportedStorageError.current = null;
  }, [sessionPersistence, store, syncBridgeSnapshot]);

  return (
    <GeometrySchedulerProvider onError={onError}>
      <AnimatePresence>
        {isInspecting && (
          <HoverInspector key="hover-inspector" hiddenTargets={hiddenTargets} paused={marquee !== null || (draft !== null && keyboardTarget !== null)}
            appearance={appearance} showOutline={preferences.showOutline} showTooltip={preferences.showTooltip}
            contextDetail={preferences.contextDetail}
            keyboardTarget={keyboardTarget} pointerTarget={pointerTarget} onPointerMove={clearKeyboardTarget} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {/* Keep saved overlays current while the inner editor animates out. */}
        {isInspecting && (
          <AnnotationLayer
            key="annotations"
            annotations={annotations}
            outlinesVisible={outlinesVisible}
            contextDetail={preferences.contextDetail}
            liveElements={liveElements}
            componentAdapter={componentAdapter}
            draft={draft}
            highlightedAnnotationId={highlightedAnnotationId}
            marquee={marquee}
            appearance={appearance}
            copyingAnnotation={copyingAnnotation}
            onEdit={openAnnotation}
            onCopyAnnotation={(id) => { void handleCopyExport(id); }}
            onToggleHidden={(id, hidden) => { store.update(id, { hidden }); }}
            onSelectHierarchyNode={handleSelectHierarchyNode}
            onDetachedTargets={handleDetachedTargets}
            onSave={saveAnnotation}
            onCancel={() => {
              setDraft(null);
              setHighlightedAnnotationId(null);
            }}
            onRemove={(id) => handleClear([id])}
          />
        )}
      </AnimatePresence>
      <InspectToolbar
        appearance={appearance}
        preferences={preferences}
        integrations={{
          bridgeConfigured: Boolean(bridge),
          controls: bridgeControls,
          consoleErrors: Boolean(bridge && consoleErrors),
          fetchFailures: Boolean(bridge && fetchFailures),
        }}
        projectKey={effectiveProjectKey}
        onPreferencesChange={handlePreferencesChange}
        onResetPreferences={handleResetPreferences}
        isInspecting={isInspecting}
        keyboardTargetLabel={keyboardTarget ? describeElement(keyboardTarget) : undefined}
        onNavigate={navigate}
        onSelectTarget={selectWithKeyboard}
        annotationCount={annotations.length}
        annotations={annotations}
        liveElements={liveElements}
        resolutionById={resolutionById}
        sessionStatus={sessionStatus}
        unresolvedAnnotations={unresolvedAnnotations}
        highlightedAnnotationId={highlightedAnnotationId}
        canUndo={store.canUndo()}
        canRedo={store.canRedo()}
        areAnimationsPaused={animationState.paused}
        outlinesVisible={outlinesVisible}
        hiddenAnnotationCount={hiddenAnnotationCount}
        copyState={copyState}
        onCopyAll={() => { void handleCopyExport(); }}
        onDownloadAll={() => handleDownloadExport()}
        onOpenAnnotation={handleOpenFromSettings}
        onDeleteSession={handleDeleteSession}
        onJumpToAnnotation={handleJumpToAnnotation}
        onEditAnnotation={handleEditFromPanel}
        onClearAnnotations={handleClear}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onAnimationsPausedChange={(paused) => animationController.setPaused(paused)}
        onOutlinesVisibleChange={(visible) => {
          setOutlinesVisible(visible);
          if (!visible) {
            setDraft((current) => (current?.annotationId !== undefined ? null : current));
            setHighlightedAnnotationId(null);
          }
        }}
        onShowAllHidden={() => { store.showAll(); }}
        onCancelSelection={draft ? () => setDraft(null) : undefined}
        onInspectChange={(inspect) => {
          setIsInspecting(inspect);
          if (!inspect) {
            setDraft(null);
            setHighlightedAnnotationId(null);
            setKeyboardTarget(null);
            pointerTarget.current = null;
          }
        }}
      />
      {fallbackExport && (
        <ExportFallbackDialog
          appearance={appearance}
          exportData={fallbackExport}
          onDownload={() => {
            const downloadResult = downloadFeedbackFile(fallbackExport.content, {
              format: fallbackExport.format,
              scope: fallbackExport.scope,
              annotationNumber: fallbackExport.annotationNumber,
            });
            if (!downloadResult.ok) {
              reportFailure(latestOnError.current, new Error(downloadResult.reason));
            }
          }}
          onClose={() => {
            setFallbackExport(null);
            setCopyState("idle");
          }}
        />
      )}
    </GeometrySchedulerProvider>
  );
}
