import {
  AiContentGenerator01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Cursor01Icon,
  Delete02Icon,
  EyeOffIcon,
  GripVerticalIcon,
  PanelRightIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  PlaySquareIcon,
  RedoIcon,
  SlidersHorizontalIcon,
  UndoIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type HugeiconsIconProps } from "@hugeicons/react";
import { motion } from "motion/react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent as ReactKeyboardEvent, type MouseEventHandler, type Ref } from "react";
import type { AnnotationRecord, AnnotationTargetState, InspectionDirection, LiveElementRegistry } from "@pageprobe/core";
import { AnnotationPanel } from "./AnnotationPanel.js";
import { ClearDialog } from "./ClearDialog.js";
import { designTokens } from "./designTokens.js";
import { overlayHostStyles } from "./outlineStyles.js";
import {
  DEFAULT_PROBE_PREFERENCES,
  formatProjectLabel,
  matchesInspectShortcut,
} from "./probePreferences.js";
import {
  SettingsPanel,
  type ProbeIntegrations,
  type SessionPersistenceStatus,
  type UnresolvedAnnotationEntry,
} from "./SettingsPanel.js";
import { ShadowOverlay } from "./ShadowOverlay.js";
import type { ProbeAppearance, ProbePreferences } from "./pageProbeAppearance.js";
import { toolbarStyles } from "./inspectToolbarStyles.js";
import { useToolbarPosition } from "./useToolbarPosition.js";
import { useToolbarTransition } from "./useToolbarTransition.js";

const isolatedDialogHostStyles = overlayHostStyles + designTokens;
const isolatedToolbarStyles = isolatedDialogHostStyles + toolbarStyles;

function getActiveElementInRoot(node: Node | null): Element | null {
  if (!node) return typeof document !== "undefined" ? document.activeElement : null;
  const root = node.getRootNode();
  if (typeof ShadowRoot === "function" && root instanceof ShadowRoot) {
    return root.activeElement;
  }
  return node.ownerDocument?.activeElement ?? null;
}

function getDeepActiveElement(): Element | null {
  if (typeof document === "undefined") return null;
  let active: Element | null = document.activeElement;
  while (active && "shadowRoot" in active && active.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

interface ToolbarButtonProps {
  icon: HugeiconsIconProps["icon"];
  expandedIcon?: HugeiconsIconProps["icon"];
  label: string;
  variant?: "inspect" | "grip" | "copy";
  copy?: { text: string; count: string };
  disabled?: boolean;
  destructive?: boolean;
  active?: boolean;
  expanded?: boolean;
  controls?: string;
  buttonRef?: Ref<HTMLButtonElement>;
  hasDialog?: boolean;
  pressed?: boolean;
  shortcut?: string;
  description?: string;
  onPointerDown?: ComponentProps<"button">["onPointerDown"];
  onLostPointerCapture?: ComponentProps<"button">["onLostPointerCapture"];
  onKeyDown?: ComponentProps<"button">["onKeyDown"];
  onClick?: MouseEventHandler<HTMLButtonElement>;
}

function ToolbarButton({
  icon, expandedIcon, label, variant, copy, disabled, destructive, active, expanded, controls, buttonRef, hasDialog,
  pressed, shortcut, description, onPointerDown, onLostPointerCapture, onKeyDown, onClick,
}: ToolbarButtonProps) {
  const glyph = <HugeiconsIcon icon={icon} strokeWidth={1.65} aria-hidden="true" />;

  return (
    <span className="pp-tool" data-variant={variant} data-destructive={destructive || undefined}>
      <button
        type="button"
        ref={buttonRef}
        aria-label={label}
        aria-description={description}
        disabled={disabled}
        data-active={active || undefined}
        aria-expanded={expanded}
        aria-pressed={pressed}
        aria-keyshortcuts={shortcut}
        aria-controls={controls}
        aria-haspopup={hasDialog ? "dialog" : undefined}
        onPointerDown={onPointerDown}
        onLostPointerCapture={onLostPointerCapture}
        onKeyDown={onKeyDown}
        onClick={onClick}
        onMouseDown={(event) => {
          const toolbar = event.currentTarget.closest(".pp-inspect-toolbar");
          const focusedElement = getActiveElementInRoot(event.currentTarget);
          if (variant !== "grip" && event.button === 0 && !toolbar?.contains(focusedElement)) {
            event.preventDefault();
          }
        }}
      >
        {expandedIcon ? (
          <span className="pp-toggle-icons" aria-hidden="true">
            {glyph}
            <HugeiconsIcon icon={expandedIcon} strokeWidth={1.65} />
          </span>
        ) : glyph}
        {copy && (
          <span className="pp-copy-label" aria-hidden="true">
            {copy.text}
            <span className="pp-copy-count">{copy.count}</span>
          </span>
        )}
      </button>
      <span className="pp-tool-tip" aria-hidden="true">{label}</span>
    </span>
  );
}

interface InspectToolbarProps {
  isInspecting: boolean;
  annotationCount: number;
  annotations?: readonly AnnotationRecord[];
  liveElements?: Pick<LiveElementRegistry, "resolve" | "pruneDisconnected">;
  resolutionById?: ReadonlyMap<string, AnnotationTargetState>;
  sessionStatus?: SessionPersistenceStatus;
  unresolvedAnnotations?: readonly UnresolvedAnnotationEntry[];
  highlightedAnnotationId?: string | null;
  canUndo?: boolean;
  canRedo?: boolean;
  areAnimationsPaused?: boolean;
  outlinesVisible?: boolean;
  hiddenAnnotationCount?: number;
  copyState?: "idle" | "copying" | "copied" | "fallback";
  appearance: ProbeAppearance;
  preferences: ProbePreferences;
  integrations: ProbeIntegrations;
  projectKey?: string;
  onPreferencesChange: (preferences: ProbePreferences) => void;
  onResetPreferences?: () => void;
  onInspectChange: (inspect: boolean) => void;
  onAnimationsPausedChange?: (paused: boolean) => void;
  onOutlinesVisibleChange?: (visible: boolean) => void;
  onShowAllHidden?: () => void;
  onCopyAll?: () => void;
  onDownloadAll?: () => void;
  onOpenAnnotation?: (annotation: AnnotationRecord) => void;
  onDeleteSession?: () => void;
  onCancelSelection?: () => void;
  onJumpToAnnotation?: (annotation: AnnotationRecord) => void;
  onEditAnnotation?: (annotation: AnnotationRecord) => void;
  onClearAnnotations?: (ids: readonly string[]) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  keyboardTargetLabel?: string;
  onNavigate: (direction: InspectionDirection) => void;
  onSelectTarget: () => void;
}

const navigationKeys: Readonly<Partial<Record<string, InspectionDirection>>> = {
  ArrowUp: "parent", ArrowDown: "child", ArrowLeft: "previous", ArrowRight: "next",
};

function isEditable(event: KeyboardEvent) {
  return event.composedPath().some((target) =>
    (target instanceof HTMLElement && target.isContentEditable) ||
    (target instanceof Element && target.matches('input, textarea, select, [role="textbox"], [role="combobox"]')),
  ) || document.designMode === "on";
}

export function InspectToolbar(props: InspectToolbarProps) {
  if (typeof document === "undefined" || !document.body) {
    return <InspectToolbarInner {...props} includeLocalStyles />;
  }
  return (
    <ShadowOverlay appearance={props.appearance} zIndex={2147483647} styles={isolatedToolbarStyles}>
      <InspectToolbarInner {...props} />
    </ShadowOverlay>
  );
}

function InspectToolbarInner({
  isInspecting, annotationCount, annotations = [], liveElements, resolutionById,
  sessionStatus, unresolvedAnnotations = [], highlightedAnnotationId,
  canUndo = false, canRedo = false,
  areAnimationsPaused: controlledPaused, outlinesVisible: controlledOutlinesVisible,
  hiddenAnnotationCount = 0, copyState = "idle", appearance, preferences, integrations, projectKey,
  includeLocalStyles = false,
  onPreferencesChange, onResetPreferences, onInspectChange, onAnimationsPausedChange, onOutlinesVisibleChange,
  onShowAllHidden, onCopyAll, onDownloadAll, onOpenAnnotation, onDeleteSession,
  onCancelSelection, onJumpToAnnotation, onEditAnnotation,
  onClearAnnotations, onUndo, onRedo, keyboardTargetLabel, onNavigate, onSelectTarget,
}: InspectToolbarProps & { includeLocalStyles?: boolean }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasOpenedSettings, setHasOpenedSettings] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [hasOpenedClear, setHasOpenedClear] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [hasOpenedPanel, setHasOpenedPanel] = useState(false);
  const [uncontrolledPaused, setUncontrolledPaused] = useState(false);
  const [uncontrolledOutlinesVisible, setUncontrolledOutlinesVisible] = useState(true);
  const areAnimationsPaused = controlledPaused ?? uncontrolledPaused;
  const outlinesVisible = controlledOutlinesVisible ?? uncontrolledOutlinesVisible;
  const animationScope = preferences.animationScope ?? "page";
  const inspectShortcut = preferences.inspectShortcut ?? DEFAULT_PROBE_PREFERENCES.inspectShortcut;
  const toolsId = useId();
  const settingsId = useId();
  const clearId = useId();
  const panelId = useId();
  const toolbar = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const inspectButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);
  const panelButton = useRef<HTMLButtonElement>(null);
  const inspectFocusOrigin = useRef<HTMLElement | null>(null);
  const shouldFocusInspect = useRef(false);
  const pendingClearFocus = useRef<"clear" | "undo" | null>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const displayedCount = annotationCount > 99 ? "99+" : String(annotationCount);
  const copyLabel = copyState === "copying" ? "Copying…" : copyState === "copied" ? "Copied" : "Copy";
  const toolbarTransition = useToolbarTransition(isExpanded, copyLabel, displayedCount);
  const { controlsInteractive } = toolbarTransition;
  const launcherCount = annotationCount === 1 ? "1 annotation" : `${annotationCount} annotations`;
  const closeSettings = useCallback((restoreFocus: boolean) => {
    setSettingsOpen(false);
    if (restoreFocus) settingsButton.current?.focus({ preventScroll: true });
  }, []);
  const closeClear = useCallback((restoreFocus: boolean) => {
    if (restoreFocus) pendingClearFocus.current = "clear";
    setClearOpen(false);
  }, []);
  const closePanel = useCallback((restoreFocus: boolean) => {
    setPanelOpen(false);
    if (restoreFocus) panelButton.current?.focus({ preventScroll: true });
  }, []);
  const closeDialogs = useCallback(() => {
    closeSettings(false);
    closeClear(false);
    closePanel(false);
  }, [closeClear, closePanel, closeSettings]);
  const {
    position,
    activeCorner,
    setCornerPreset,
    applySavedPosition,
    resetPosition,
    launcherEvents,
  } = useToolbarPosition(toolbar, isExpanded, closeDialogs, projectKey);
  const leftAnchored = activeCorner === "top-left" || activeCorner === "bottom-left";
  const topAnchored = activeCorner === "top-left" || activeCorner === "top-right";

  useEffect(() => {
    if (annotationCount === 0 && clearOpen) {
      setClearOpen(false);
    }
  }, [annotationCount, clearOpen]);

  useLayoutEffect(() => {
    if (clearOpen || !pendingClearFocus.current) return;
    const target = pendingClearFocus.current;
    pendingClearFocus.current = null;
    if (target === "clear" && annotationCount > 0 && !clearButton.current?.disabled) {
      clearButton.current?.focus({ preventScroll: true });
    } else if (canUndo && !undoButton.current?.disabled) {
      undoButton.current?.focus({ preventScroll: true });
    } else if (isExpanded) {
      inspectButton.current?.focus({ preventScroll: true });
    } else {
      launcher.current?.focus({ preventScroll: true });
    }
  }, [annotationCount, canUndo, clearOpen, isExpanded]);

  const setInspection = useCallback((next: boolean, keyboard = false) => {
    if (next && keyboard) {
      const focused = getDeepActiveElement();
      inspectFocusOrigin.current = focused instanceof HTMLElement ? focused : null;
      shouldFocusInspect.current = true;
    } else if (!next) {
      shouldFocusInspect.current = false;
      const previous = inspectFocusOrigin.current;
      inspectFocusOrigin.current = null;
      if (getActiveElementInRoot(inspectButton.current) === inspectButton.current && previous?.isConnected) {
        previous.focus({ preventScroll: true });
      }
    }
    onInspectChange(next);
  }, [onInspectChange]);

  useLayoutEffect(() => {
    if (!isInspecting || !controlsInteractive || !shouldFocusInspect.current) return;
    const frame = window.requestAnimationFrame(() => {
      shouldFocusInspect.current = false;
      inspectButton.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [controlsInteractive, isInspecting]);

  function handleInspectKey(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (!isInspecting || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return;
    const direction = Object.hasOwn(navigationKeys, event.key) ? navigationKeys[event.key] : undefined;
    if (direction) onNavigate(direction);
    else if (event.key === "Enter") {
      if (!event.repeat) onSelectTarget();
    } else if ((event.key === "Escape" || event.key === " ") && !onCancelSelection) setInspection(false);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || isEditable(event)) return;
      if (event.key === "Escape" && onCancelSelection) {
        event.preventDefault();
        onCancelSelection();
      } else if (isExpanded && !settingsOpen && !clearOpen && !panelOpen && !onCancelSelection && (event.ctrlKey || event.metaKey) && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === "z" && !event.shiftKey && canUndo && onUndo) {
          event.preventDefault();
          onUndo();
        } else if (((key === "z" && event.shiftKey) || (key === "y" && !event.shiftKey && event.ctrlKey)) && canRedo && onRedo) {
          event.preventDefault();
          onRedo();
        }
      } else if (matchesInspectShortcut(event, inspectShortcut) && !settingsOpen && !clearOpen && !panelOpen) {
        event.preventDefault();
        if (!isExpanded) setIsExpanded(true);
        setInspection(!isInspecting, true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canRedo, canUndo, clearOpen, inspectShortcut, isExpanded, isInspecting, onCancelSelection, onRedo, onUndo, panelOpen, setInspection, settingsOpen]);

  return (
    <>
      <motion.div ref={toolbar} className="pp-inspect-toolbar" data-pageprobe-ui data-expanded={isExpanded} data-settings-open={settingsOpen || clearOpen || panelOpen}
        style={{
          ...toolbarTransition.style,
          left: leftAnchored ? 8 : "auto",
          right: leftAnchored ? "auto" : position?.right,
          top: topAnchored ? 8 : "auto",
          bottom: topAnchored ? "auto" : position?.bottom,
        }}
        {...appearance} dir="ltr" role="group" aria-label="PageProbe">
        {includeLocalStyles && <style>{toolbarStyles}</style>}
        <span className="pp-annotation-count" role="status">
          <span aria-hidden="true">{displayedCount}</span>
          <span className="pp-status">{launcherCount}</span>
        </span>
        <div id={toolsId} ref={toolbarTransition.tools} className="pp-tools"
          aria-hidden={!controlsInteractive}>
          <div ref={toolbarTransition.toolsRow} className="pp-tools-row">
            <ToolbarButton icon={GripVerticalIcon} variant="grip" label="Move toolbar"
              description="Drag or use arrow keys to move" {...launcherEvents} />
            <ToolbarButton icon={Cursor01Icon} variant="inspect" label="Inspect" pressed={isInspecting}
              shortcut={inspectShortcut === "off" ? undefined : inspectShortcut}
              description="In Inspect, use arrows to navigate, Enter to select, and Space to exit"
              buttonRef={inspectButton} onKeyDown={handleInspectKey}
              onClick={() => setInspection(!isInspecting)} />
            <ToolbarButton icon={UndoIcon} label="Undo annotation" buttonRef={undoButton} disabled={!canUndo} onClick={onUndo} />
            <ToolbarButton icon={RedoIcon} label="Redo annotation" disabled={!canRedo} onClick={onRedo} />
            <span className="pp-tool-divider" aria-hidden="true" />
            <ToolbarButton
              icon={areAnimationsPaused ? PlayCircleIcon : PauseCircleIcon}
              label={animationScope === "selection"
                ? (areAnimationsPaused ? "Resume selected element animations" : "Pause selected element animations")
                : (areAnimationsPaused ? "Resume website animations" : "Pause website animations")}
              description={animationScope === "selection"
                ? "Applies to the current element or group selection"
                : undefined}
              pressed={areAnimationsPaused}
              active={areAnimationsPaused}
              onClick={() => {
                const next = !areAnimationsPaused;
                if (controlledPaused === undefined) setUncontrolledPaused(next);
                onAnimationsPausedChange?.(next);
              }}
            />
            <ToolbarButton
              icon={PanelRightIcon}
              label="Panel"
              description="Manage saved annotations"
              buttonRef={panelButton}
              expanded={panelOpen}
              controls={panelOpen ? panelId : undefined}
              hasDialog
              onClick={() => {
                if (panelOpen) closePanel(true);
                else {
                  if (settingsOpen) closeSettings(false);
                  if (clearOpen) closeClear(false);
                  setHasOpenedPanel(true);
                  setPanelOpen(true);
                }
              }}
            />
            <ToolbarButton icon={PlaySquareIcon} label="Preview" disabled />
            <ToolbarButton
              icon={outlinesVisible ? ViewIcon : EyeOffIcon}
              label={outlinesVisible ? "Hide outlines" : "Show outlines"}
              description={
                outlinesVisible && hiddenAnnotationCount > 0
                  ? `${hiddenAnnotationCount} ${hiddenAnnotationCount === 1 ? "annotation" : "annotations"} hidden individually`
                  : "Show or hide saved annotation outlines and markers"
              }
              pressed={!outlinesVisible}
              active={!outlinesVisible}
              onClick={() => {
                const next = !outlinesVisible;
                if (controlledOutlinesVisible === undefined) setUncontrolledOutlinesVisible(next);
                onOutlinesVisibleChange?.(next);
              }}
            />
            <ToolbarButton
              icon={Delete02Icon}
              label="Clear"
              destructive
              disabled={annotationCount === 0}
              buttonRef={clearButton}
              expanded={clearOpen}
              controls={clearOpen ? clearId : undefined}
              hasDialog
              onClick={() => {
                if (clearOpen) closeClear(true);
                else {
                  if (settingsOpen) closeSettings(false);
                  if (panelOpen) closePanel(false);
                  setHasOpenedClear(true);
                  setClearOpen(true);
                }
              }}
            />
            <ToolbarButton icon={SlidersHorizontalIcon} label="Settings" buttonRef={settingsButton}
              expanded={settingsOpen} controls={settingsOpen ? settingsId : undefined} hasDialog
              onClick={() => {
                if (settingsOpen) closeSettings(true);
                else {
                  if (clearOpen) closeClear(false);
                  if (panelOpen) closePanel(false);
                  setHasOpenedSettings(true);
                  setSettingsOpen(true);
                }
              }} />
            <span className="pp-tool-divider" aria-hidden="true" />
            <ToolbarButton
              icon={copyState === "copied" ? CheckmarkCircle02Icon : Copy01Icon}
              label={copyState === "copying" ? "Copying feedback…" : copyState === "copied" ? "Copied feedback" : "Copy Prompt"}
              variant="copy"
              copy={{
                text: copyLabel,
                count: displayedCount,
              }}
              active={copyState === "copied"}
              disabled={annotationCount === 0 || !onCopyAll || copyState === "copying"}
              onClick={onCopyAll}
            />
          </div>
        </div>
        <ToolbarButton
          icon={AiContentGenerator01Icon}
          expandedIcon={Cancel01Icon}
          label={isExpanded ? "Collapse PageProbe toolbar" : "Open PageProbe toolbar"}
          expanded={isExpanded}
          controls={toolsId}
          buttonRef={launcher}
          description="Drag or use arrow keys to move"
          {...launcherEvents}
          onClick={(event) => {
            if (isExpanded) {
              if (settingsOpen) closeSettings(false);
              if (clearOpen) closeClear(false);
              if (panelOpen) closePanel(false);
              const activeElement = getActiveElementInRoot(toolbar.current);
              if (settingsOpen || clearOpen || panelOpen || toolbar.current?.contains(activeElement)) {
                launcher.current?.focus({ preventScroll: true });
              }
            }
            setInspection(!isExpanded, event.detail === 0);
            setIsExpanded(!isExpanded);
          }}
        />
        <span className="pp-status" role="status">{
          copyState === "copying"
            ? "Copying feedback to clipboard"
            : copyState === "copied"
              ? `Copied ${launcherCount} to clipboard`
              : copyState === "fallback"
                ? "Clipboard unavailable. Manual copy dialog opened."
                : sessionStatus?.errorMessage
                  ? sessionStatus.errorMessage
                  : isInspecting
                    ? keyboardTargetLabel ?? "Click, drag, or use the arrow keys on Inspect to choose an element"
                    : ""
        }</span>
      </motion.div>
      {hasOpenedSettings && (
        <ShadowOverlay appearance={appearance} zIndex={2147483647} styles={isolatedDialogHostStyles}>
          <SettingsPanel
            id={settingsId}
            open={settingsOpen}
            anchor={toolbar}
            trigger={settingsButton}
            anchorRight={position?.right}
            anchorBottom={position?.bottom}
            appearance={appearance}
            preferences={preferences}
            integrations={integrations}
            projectKey={projectKey}
            projectLabel={formatProjectLabel(projectKey)}
            annotationCount={annotationCount}
            outlinesVisible={outlinesVisible}
            hiddenAnnotationCount={hiddenAnnotationCount}
            copyState={copyState}
            sessionStatus={sessionStatus}
            unresolvedAnnotations={unresolvedAnnotations}
            toolbarPosition={position}
            activeToolbarCorner={activeCorner}
            onToolbarCornerChange={setCornerPreset}
            onResetToolbarPosition={resetPosition}
            onImportSettings={(importedPreferences, importedPosition) => {
              onPreferencesChange(importedPreferences);
              if (importedPosition) applySavedPosition(importedPosition);
            }}
            onResetSettings={() => {
              resetPosition();
              if (onResetPreferences) {
                onResetPreferences();
              } else {
                onPreferencesChange({ ...DEFAULT_PROBE_PREFERENCES });
              }
            }}
            onOutlinesVisibleChange={(next) => {
              if (controlledOutlinesVisible === undefined) setUncontrolledOutlinesVisible(next);
              onOutlinesVisibleChange?.(next);
            }}
            onShowAllHidden={onShowAllHidden}
            onOpenAnnotation={onOpenAnnotation}
            onDeleteSession={onDeleteSession}
            onCopyAll={onCopyAll}
            onDownloadAll={onDownloadAll}
            onChange={onPreferencesChange}
            onClose={closeSettings}
          />
        </ShadowOverlay>
      )}
      {hasOpenedClear && (
        <ShadowOverlay appearance={appearance} zIndex={2147483647} styles={isolatedDialogHostStyles}>
          <ClearDialog
            id={clearId}
            open={clearOpen}
            annotations={annotations}
            resolutionById={resolutionById}
            anchor={toolbar}
            trigger={clearButton}
            appearance={appearance}
            onConfirm={(ids) => {
              const clearingAll = ids.length >= annotations.length;
              pendingClearFocus.current = clearingAll ? "undo" : "clear";
              setClearOpen(false);
              onClearAnnotations?.(ids);
            }}
            onClose={closeClear}
          />
        </ShadowOverlay>
      )}
      {hasOpenedPanel && (
        <ShadowOverlay appearance={appearance} zIndex={2147483647} styles={isolatedDialogHostStyles}>
          <AnnotationPanel
            id={panelId}
            open={panelOpen}
            annotations={annotations}
            liveElements={liveElements}
            highlightedAnnotationId={highlightedAnnotationId}
            canUndo={canUndo}
            anchor={toolbar}
            trigger={panelButton}
            appearance={appearance}
            onJump={(annotation) => onJumpToAnnotation?.(annotation)}
            onEdit={(annotation) => {
              setPanelOpen(false);
              onEditAnnotation?.(annotation);
            }}
            onDelete={(id) => onClearAnnotations?.([id])}
            onBulkDelete={(ids) => onClearAnnotations?.(ids)}
            onUndo={onUndo}
            onClose={closePanel}
          />
        </ShadowOverlay>
      )}
    </>
  );
}
