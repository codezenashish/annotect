import {
  Cancel01Icon,
  Cursor01Icon,
  Download01Icon,
  File01Icon,
  FloppyDiskIcon,
  KeyboardIcon,
  PaintBoardIcon,
  PauseCircleIcon,
  PlugIcon,
  RotateLeft01Icon,
  ScanIcon,
  Target01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type HugeiconsIconProps } from "@hugeicons/react";
import { motion, useReducedMotion } from "motion/react";
import { useCallback, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import type { AnnotationRecord, AnnotationTargetState } from "@pageprobe/core";
import { copyFeedbackToClipboard } from "@pageprobe/core";
import {
  accentOptions,
  type ContextDetailLevel,
  type InspectShortcut,
  type ProbeAppearance,
  type ProbePreferences,
} from "./pageProbeAppearance.js";
import { pageProbeVersion } from "./designTokens.js";
import {
  CONTEXT_DETAIL_OPTIONS,
  INSPECT_SHORTCUT_OPTIONS,
  MAX_SETTINGS_JSON_BYTES,
  exportSettingsJson,
  importSettingsJson,
  normalizePreferences,
} from "./probePreferences.js";
import { settingsStyles } from "./settingsStyles.js";
import { preferencesPanelStyles } from "./preferencesPanelStyles.js";
import type { ToolbarCornerPreset, ToolbarPosition } from "./toolbarPosition.js";
import { useToolbarAnchoredDialog } from "./useToolbarAnchoredDialog.js";

const panelSpring = { type: "spring", stiffness: 390, damping: 35, mass: 0.8 } as const;
const instantTransition = { duration: 0 };
const tabs = ["General", "Appearance", "Integrations"] as const;

const cornerPresets: readonly { preset: ToolbarCornerPreset; label: string }[] = [
  { preset: "top-left", label: "Top left" },
  { preset: "top-right", label: "Top right" },
  { preset: "bottom-left", label: "Bottom left" },
  { preset: "bottom-right", label: "Bottom right" },
];

export interface ProbeIntegrations {
  bridgeConfigured: boolean;
  consoleErrors: boolean;
  fetchFailures: boolean;
}

export interface SessionPersistenceStatus {
  readonly enabled: boolean;
  readonly projectId: string;
  readonly sessionId: string;
  readonly storageStatus: "ready" | "unavailable" | "error" | "disabled";
  readonly errorMessage?: string;
}

export interface UnresolvedAnnotationEntry {
  readonly annotation: AnnotationRecord;
  readonly state: AnnotationTargetState;
}

interface SettingsPanelProps {
  id: string;
  open: boolean;
  initialTab?: 0 | 1 | 2;
  trigger: RefObject<HTMLButtonElement | null>;
  anchor: RefObject<HTMLDivElement | null>;
  anchorRight?: number;
  anchorBottom?: number;
  appearance: ProbeAppearance;
  preferences: ProbePreferences;
  integrations: ProbeIntegrations;
  sessionStatus?: SessionPersistenceStatus;
  unresolvedAnnotations?: readonly UnresolvedAnnotationEntry[];
  projectKey?: string;
  projectLabel?: string;
  annotationCount?: number;
  outlinesVisible?: boolean;
  hiddenAnnotationCount?: number;
  copyState?: "idle" | "copying" | "copied" | "fallback";
  toolbarPosition?: ToolbarPosition;
  activeToolbarCorner?: ToolbarCornerPreset | "custom";
  onToolbarCornerChange?: (corner: ToolbarCornerPreset) => void;
  onResetToolbarPosition?: () => void;
  onImportSettings?: (preferences: Required<ProbePreferences>, toolbarPosition?: ToolbarPosition) => void;
  onResetSettings?: () => void;
  onOutlinesVisibleChange?: (visible: boolean) => void;
  onShowAllHidden?: () => void;
  onOpenAnnotation?: (annotation: AnnotationRecord) => void;
  onDeleteSession?: () => void;
  onCopyAll?: () => void;
  onDownloadAll?: () => void;
  onChange: (preferences: ProbePreferences) => void;
  onClose: (restoreFocus: boolean) => void;
}

function SettingsGroup({ title, label, icon, children }: {
  title: string;
  label?: string;
  icon: HugeiconsIconProps["icon"];
  children: ReactNode;
}) {
  return (
    <section className="pp-setting-group" aria-label={label ?? title}>
      <h3><HugeiconsIcon icon={icon} aria-hidden="true" /><span title={title}>{title}</span></h3>
      <div className="pp-settings-card">{children}</div>
    </section>
  );
}

function SettingSwitch({ label, visibleLabel = label, description, checked, onChange }: {
  label: string;
  visibleLabel?: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const descriptionId = useId();
  return (
    <button className="pp-setting-row pp-setting-switch" type="button" role="switch"
      aria-checked={checked} aria-label={label} aria-describedby={description ? descriptionId : undefined}
      onClick={() => onChange(!checked)}>
      <span className="pp-setting-copy">
        <span title={visibleLabel}>{visibleLabel}</span>
        {description && <small id={descriptionId} title={description}>{description}</small>}
      </span>
      <span className="pp-switch-track" aria-hidden="true" />
    </button>
  );
}

function IntegrationStatus({ label, children, active, tone }: {
  label: string; children: ReactNode; active: boolean; tone?: "warning";
}) {
  return (
    <div className="pp-setting-row">
      <span>{label}</span>
      <span className="pp-setting-status" data-active={active || undefined} data-tone={tone}>{children}</span>
    </div>
  );
}

function sessionStorageLabel(status: SessionPersistenceStatus["storageStatus"]): string {
  switch (status) {
    case "ready":
      return "Saved locally";
    case "disabled":
      return "Off";
    case "unavailable":
      return "Unavailable";
    case "error":
      return "Storage error";
  }
}

function unresolvedEntryLabel(entry: UnresolvedAnnotationEntry): string {
  const { annotation } = entry;
  if (annotation.kind === "area") {
    return annotation.groupName ?? `${annotation.elements.length} ${annotation.elements.length === 1 ? "element" : "elements"}`;
  }
  return annotation.elements[0]?.label ?? "Detached element";
}

function triggerJsonDownload(content: string, filename: string): boolean {
  if (
    typeof document === "undefined" ||
    typeof Blob !== "function" ||
    typeof URL?.createObjectURL !== "function"
  ) {
    return false;
  }

  let url: string | undefined;
  const link = document.createElement("a");
  try {
    const blob = new Blob([content], { type: "application/json;charset=utf-8" });
    url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    link.style.display = "none";
    document.body?.appendChild(link);
    link.click();
    return true;
  } catch {
    return false;
  } finally {
    link.remove?.();
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore cleanup errors if URL was already revoked.
      }
    }
  }
}

export function SettingsPanel({
  id, open, initialTab = 0, anchor, trigger, anchorRight, anchorBottom, appearance, preferences, integrations,
  sessionStatus, unresolvedAnnotations = [],
  projectKey, projectLabel, annotationCount = 0, outlinesVisible = true, hiddenAnnotationCount = 0,
  copyState = "idle", toolbarPosition, activeToolbarCorner = "bottom-right",
  onToolbarCornerChange, onResetToolbarPosition, onImportSettings, onResetSettings,
  onOutlinesVisibleChange, onShowAllHidden, onOpenAnnotation, onDeleteSession,
  onCopyAll, onDownloadAll, onChange, onClose,
}: SettingsPanelProps) {
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion ? instantTransition : panelSpring;
  const [activeTab, setActiveTab] = useState<number>(initialTab);
  const [importDraft, setImportDraft] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const tabList = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const handleOpen = useCallback(() => {
    setActiveTab(initialTab);
    setFeedback(null);
    if (scrollArea.current) scrollArea.current.scrollTop = 0;
    tabList.current?.querySelectorAll("button")[initialTab]?.focus({ preventScroll: true });
  }, [initialTab]);

  useToolbarAnchoredDialog({
    open,
    panel,
    anchor,
    trigger,
    anchorRight,
    anchorBottom,
    onClose,
    onOpen: handleOpen,
  });

  const handleApplyImport = useCallback((rawJson: string) => {
    const result = importSettingsJson(rawJson);
    if (!result.ok) {
      setFeedback({ tone: "error", message: result.error });
      return;
    }
    if (onImportSettings) {
      onImportSettings(result.preferences, result.toolbarPosition);
    } else {
      onChange(result.preferences);
    }
    setImportDraft("");
    setFeedback({ tone: "success", message: "Settings imported and saved." });
  }, [onChange, onImportSettings]);

  const handleCopySettingsJson = useCallback(async () => {
    const payload = exportSettingsJson(preferences, { toolbarPosition, projectKey });
    const result = await copyFeedbackToClipboard(payload);
    if (result.ok) {
      setFeedback({ tone: "success", message: "Settings JSON copied to clipboard." });
      return;
    }
    setImportDraft(payload);
    setFeedback({ tone: "error", message: "Clipboard unavailable. Settings JSON placed in the box below." });
  }, [preferences, projectKey, toolbarPosition]);

  const handleDownloadSettingsJson = useCallback(() => {
    const payload = exportSettingsJson(preferences, { toolbarPosition, projectKey });
    if (triggerJsonDownload(payload, "pageprobe-settings.json")) {
      setFeedback({ tone: "success", message: "Downloaded pageprobe-settings.json." });
      return;
    }
    setFeedback({ tone: "error", message: "Settings file download is unavailable." });
  }, [preferences, projectKey, toolbarPosition]);

  const handleReset = useCallback(() => {
    if (onResetSettings) {
      onResetSettings();
    } else {
      onChange(normalizePreferences());
    }
    setImportDraft("");
    setFeedback({ tone: "success", message: "Settings reset to defaults." });
  }, [onChange, onResetSettings]);

  function selectTab(index: number) {
    setActiveTab(index);
    if (scrollArea.current) scrollArea.current.scrollTop = 0;
  }

  const activeShortcut = preferences.inspectShortcut ?? "Alt+Shift+I";
  const footerFeedback = activeTab === 2 ? null : feedback;
  const footerNote = footerFeedback?.message ?? `Saved for ${projectLabel ?? "this project"}`;

  return (
    <section ref={panel} id={id} data-pageprobe-ui data-open={open} inert={!open} {...appearance}
      className="pp-settings-panel pp-preferences-panel" dir="ltr" role="dialog" aria-labelledby={`${id}-title`}
      aria-hidden={!open}>
      <style>{settingsStyles + preferencesPanelStyles}</style>
      <motion.div className="pp-settings-surface"
        initial={open ? { opacity: 0, y: reduceMotion ? 0 : 6 } : false}
        animate={{ opacity: open ? 1 : 0, y: open || reduceMotion ? 0 : 6 }}
        transition={transition}
      >
        <header className="pp-settings-header">
          <span className="pp-settings-logo" aria-hidden="true">
            <HugeiconsIcon icon={ScanIcon} strokeWidth={1.75} />
          </span>
          <div className="pp-settings-brand">
            <h2 id={`${id}-title`}>Visor <span className="pp-settings-sr-only">Settings</span></h2>
            <span className="pp-version">Preferences · v{pageProbeVersion}</span>
          </div>
          <button type="button" className="pp-settings-close" aria-label="Close settings"
            onClick={() => onClose(true)}>
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>
        <div ref={tabList} className="pp-settings-tabs" role="tablist" aria-label="Settings categories"
          onKeyDown={(event) => {
            const next = {
              ArrowLeft: (activeTab + tabs.length - 1) % tabs.length,
              ArrowRight: (activeTab + 1) % tabs.length,
              Home: 0,
              End: tabs.length - 1,
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            selectTab(next);
            tabList.current?.querySelectorAll("button")[next]?.focus({ preventScroll: true });
          }}>
          <motion.span className="pp-settings-tab-selection" aria-hidden="true" initial={false}
            animate={{ x: `${activeTab * 100}%` }} transition={transition} />
          {tabs.map((tab, index) => (
            <button key={tab} id={`${id}-tab-${index}`} type="button" role="tab" title={tab}
              aria-selected={index === activeTab} aria-controls={`${id}-content-${index}`}
              tabIndex={index === activeTab ? 0 : -1}
              onClick={() => selectTab(index)}>{tab}</button>
          ))}
        </div>
        <div ref={scrollArea} className="pp-settings-scroll">
          {tabs.map((tab, index) => (
            <motion.div key={tab} className="pp-settings-content" id={`${id}-content-${index}`}
              role="tabpanel" aria-labelledby={`${id}-tab-${index}`} hidden={index !== activeTab}
              tabIndex={index === 2 ? 0 : undefined}
              initial={false}
              animate={{ opacity: index === activeTab ? 1 : 0, y: index === activeTab || reduceMotion ? 0 : 4 }}
              transition={index === activeTab ? transition : instantTransition}>
              {index === activeTab && (
                index === 0 ? (
                  <>
                    <SettingsGroup title="Inspection" icon={Cursor01Icon}>
                      <SettingSwitch label="Hover outline" description="Highlight elements on hover"
                        checked={preferences.showOutline}
                        onChange={(showOutline) => onChange({ ...preferences, showOutline })} />
                      <SettingSwitch label="Element tooltip" description="Show dimensions and selectors"
                        checked={preferences.showTooltip}
                        onChange={(showTooltip) => onChange({ ...preferences, showTooltip })} />
                      {onOutlinesVisibleChange && (
                        <SettingSwitch
                          label="Saved outlines"
                          description="Display annotation markers"
                          checked={outlinesVisible}
                          onChange={onOutlinesVisibleChange}
                        />
                      )}
                      <div className="pp-setting-row">
                        <label className="pp-setting-copy" htmlFor={`${id}-context-detail`}>
                          <span>Context detail</span>
                          <small className="pp-settings-sr-only" id={`${id}-context-detail-desc`}>
                            Control style and element metadata density across hover, editor, and exports.
                          </small>
                        </label>
                        <select
                          id={`${id}-context-detail`}
                          className="pp-setting-select"
                          aria-describedby={`${id}-context-detail-desc`}
                          value={preferences.contextDetail ?? "standard"}
                          onChange={(event) => {
                            const value = event.currentTarget.value as ContextDetailLevel;
                            if (CONTEXT_DETAIL_OPTIONS.some((option) => option.value === value)) {
                              onChange({ ...preferences, contextDetail: value });
                            }
                          }}
                        >
                          {CONTEXT_DETAIL_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </div>
                      {hiddenAnnotationCount > 0 && onShowAllHidden && (
                        <div className="pp-setting-actions">
                          <button
                            type="button"
                            className="pp-setting-action-btn"
                            onClick={onShowAllHidden}
                          >
                            Show {hiddenAnnotationCount} hidden {hiddenAnnotationCount === 1 ? "annotation" : "annotations"}
                          </button>
                        </div>
                      )}
                    </SettingsGroup>
                    <SettingsGroup title="Shortcuts" icon={KeyboardIcon}>
                      <div className="pp-setting-row">
                        <label className="pp-setting-copy" htmlFor={`${id}-inspect-shortcut`}>
                          <span>Toggle inspect</span>
                          <small className="pp-settings-sr-only" id={`${id}-inspect-shortcut-desc`}>
                            Global keyboard shortcut when not typing in an input.
                          </small>
                        </label>
                        <select
                          id={`${id}-inspect-shortcut`}
                          className="pp-setting-select pp-shortcut-select"
                          aria-describedby={`${id}-inspect-shortcut-desc`}
                          value={activeShortcut}
                          onChange={(event) => {
                            const value = event.currentTarget.value as InspectShortcut;
                            if (INSPECT_SHORTCUT_OPTIONS.some((option) => option.value === value)) {
                              onChange({ ...preferences, inspectShortcut: value });
                            }
                          }}
                        >
                          {INSPECT_SHORTCUT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>{option.label.replaceAll("+", " + ")}</option>
                          ))}
                        </select>
                      </div>
                      <dl className="pp-shortcut-list" aria-label="Keyboard shortcuts reference">
                        <div className="pp-shortcut-item">
                          <dt title="Cancel selection or close dialog">Cancel selection</dt>
                          <dd><kbd className="pp-shortcut-key">Esc</kbd></dd>
                        </div>
                        <div className="pp-shortcut-item">
                          <dt>Undo annotation</dt>
                          <dd><kbd className="pp-shortcut-key">Ctrl / ⌘ + Z</kbd></dd>
                        </div>
                        <div className="pp-shortcut-item">
                          <dt title="Navigate targets or move launcher">Navigate elements</dt>
                          <dd><kbd className="pp-shortcut-key" aria-label="Arrow keys">↑ ↓ ← →</kbd></dd>
                        </div>
                      </dl>
                    </SettingsGroup>
                    <SettingsGroup title="Animations" icon={PauseCircleIcon}>
                      <div className="pp-setting-row">
                        <label className="pp-setting-copy" htmlFor={`${id}-animation-scope`}>
                          <span>Pause scope</span>
                          <small className="pp-settings-sr-only" id={`${id}-animation-scope-desc`}>
                            Pause the whole page or only the current selection.
                          </small>
                        </label>
                        <select
                          id={`${id}-animation-scope`}
                          className="pp-setting-select"
                          aria-describedby={`${id}-animation-scope-desc`}
                          value={preferences.animationScope ?? "page"}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            if (value === "page" || value === "selection") {
                              onChange({ ...preferences, animationScope: value });
                            }
                          }}
                        >
                          <option value="page">Whole page</option>
                          <option value="selection">Selected element</option>
                        </select>
                      </div>
                      <SettingSwitch
                        label="Pause playing videos"
                        visibleLabel="Pause videos"
                        checked={preferences.pauseVideos ?? true}
                        onChange={(pauseVideos) => onChange({ ...preferences, pauseVideos })}
                      />
                    </SettingsGroup>
                  </>
                ) : index === 1 ? (
                  <>
                    <SettingsGroup title="Colors" icon={PaintBoardIcon}>
                      <div className="pp-setting-row">
                        <label className="pp-setting-copy" htmlFor={`${id}-theme`}>Theme</label>
                        <select id={`${id}-theme`} aria-label="Theme" className="pp-theme-select" value={preferences.theme}
                          onChange={(event) => {
                            const theme = event.currentTarget.value;
                            if (theme === "system" || theme === "light" || theme === "dark") onChange({ ...preferences, theme });
                          }}>
                          <option value="system">System</option>
                          <option value="light">Light</option>
                          <option value="dark">Dark</option>
                        </select>
                      </div>
                      <fieldset className="pp-setting-swatches">
                        <legend>Accent</legend>
                        <div>
                          {accentOptions.map(({ name, color }) => (
                            <label className="pp-setting-swatch" key={name} title={name}
                              style={{ "--pp-swatch": `var(${color})` } as CSSProperties}>
                              <input type="radio" name={`${id}-accent`} aria-label={name}
                                checked={preferences.accent === name}
                                onChange={() => onChange({ ...preferences, accent: name })} />
                              <span aria-hidden="true" />
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    </SettingsGroup>
                    <SettingsGroup title="Toolbar position" icon={Target01Icon}>
                      <div className="pp-setting-stack">
                        <span className="pp-setting-copy">
                          <span>Anchor corner</span>
                          <small title="Snap the floating toolbar to a corner or drag the launcher directly.">Snap the floating toolbar to a corner or drag the launcher directly.</small>
                        </span>
                        <div className="pp-corner-grid" role="group" aria-label="Toolbar corner presets">
                          {cornerPresets.map(({ preset, label }) => {
                            const isCurrent = activeToolbarCorner === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                className="pp-corner-btn"
                                aria-pressed={isCurrent}
                                data-active={isCurrent || undefined}
                                disabled={!onToolbarCornerChange}
                                onClick={() => onToolbarCornerChange?.(preset)}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="pp-setting-actions">
                          <button
                            type="button"
                            className="pp-setting-action-btn"
                            disabled={!onResetToolbarPosition || (activeToolbarCorner === "bottom-right" && !toolbarPosition)}
                            onClick={onResetToolbarPosition}
                          >
                            Reset position
                          </button>
                        </div>
                      </div>
                    </SettingsGroup>
                  </>
                ) : (
                  <>
                    <SettingsGroup title="Export" icon={Download01Icon}>
                      <div className="pp-setting-row">
                        <label className="pp-setting-copy" htmlFor={`${id}-export-format`}>
                          <span>Format</span>
                          <small id={`${id}-export-format-desc`} title="Choose Markdown prompt or structured JSON.">
                            Choose Markdown prompt or structured JSON.
                          </small>
                        </label>
                        <select
                          id={`${id}-export-format`}
                          className="pp-setting-select"
                          aria-describedby={`${id}-export-format-desc`}
                          value={preferences.exportFormat ?? "markdown"}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            if (value === "markdown" || value === "json") {
                              onChange({ ...preferences, exportFormat: value });
                            }
                          }}
                        >
                          <option value="markdown">Markdown</option>
                          <option value="json">JSON</option>
                        </select>
                      </div>
                      {(preferences.exportFormat ?? "markdown") === "markdown" && (
                        <div className="pp-setting-stack">
                          <label className="pp-setting-copy" htmlFor={`${id}-export-template`}>
                            <span>Custom template (optional)</span>
                            <small id={`${id}-export-template-desc`}>
                              Placeholders: {"{{route}}"}, {"{{count}}"}, {"{{annotations}}"}, {"{{exportedAt}}"}
                            </small>
                          </label>
                          <textarea
                            id={`${id}-export-template`}
                            className="pp-setting-textarea"
                            aria-describedby={`${id}-export-template-desc`}
                            placeholder="Leave blank for the default Markdown prompt"
                            rows={3}
                            value={preferences.exportTemplate ?? ""}
                            onChange={(event) => onChange({ ...preferences, exportTemplate: event.currentTarget.value })}
                          />
                          {preferences.exportTemplate && (
                            <div className="pp-setting-actions">
                              <button
                                type="button"
                                className="pp-setting-action-btn"
                                onClick={() => onChange({ ...preferences, exportTemplate: "" })}
                              >
                                Reset template
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="pp-setting-actions">
                        <button
                          type="button"
                          className="pp-setting-action-btn"
                          data-active={copyState === "copied" || undefined}
                          disabled={annotationCount === 0 || !onCopyAll || copyState === "copying"}
                          onClick={onCopyAll}
                        >
                          {copyState === "copying" ? "Copying…" : copyState === "copied" ? "Copied" : "Copy all"}
                        </button>
                        <button
                          type="button"
                          className="pp-setting-action-btn"
                          disabled={annotationCount === 0 || !onDownloadAll}
                          onClick={onDownloadAll}
                        >
                          Download
                        </button>
                      </div>
                    </SettingsGroup>
                    <SettingsGroup title="Settings JSON" icon={File01Icon}>
                      <div className="pp-setting-row">
                        <span className="pp-setting-copy">
                          <span>Project scope</span>
                          <small title="Preferences persist locally per project.">Preferences persist locally per project.</small>
                        </span>
                        <span className="pp-settings-scope-badge" title={projectLabel ?? "default"}>
                          {projectLabel ?? "default"}
                        </span>
                      </div>
                      <div className="pp-setting-stack">
                        <div className="pp-setting-actions">
                          <button
                            type="button"
                            className="pp-setting-action-btn"
                            onClick={() => { void handleCopySettingsJson(); }}
                          >
                            Copy JSON
                          </button>
                          <button
                            type="button"
                            className="pp-setting-action-btn"
                            onClick={handleDownloadSettingsJson}
                          >
                            Export JSON
                          </button>
                          <button
                            type="button"
                            className="pp-setting-action-btn"
                            onClick={() => fileInput.current?.click()}
                          >
                            Import file
                          </button>
                          <input
                            ref={fileInput}
                            type="file"
                            accept=".json,application/json"
                            className="pp-settings-file-input"
                            aria-label="Import settings JSON file"
                            onChange={(event) => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = "";
                              if (!file) return;
                              if (file.size > MAX_SETTINGS_JSON_BYTES) {
                                setFeedback({
                                  tone: "error",
                                  message: `Settings file exceeds the ${MAX_SETTINGS_JSON_BYTES} byte limit.`,
                                });
                                return;
                              }
                              void file.text().then(handleApplyImport, () => {
                                setFeedback({ tone: "error", message: "Could not read settings file." });
                              });
                            }}
                          />
                        </div>
                        <label className="pp-setting-copy" htmlFor={`${id}-import-json`}>
                          <span>Import settings JSON</span>
                          <small id={`${id}-import-json-desc`} title="Validated before applying; invalid JSON never overwrites current settings.">
                            Validated before applying; invalid JSON never overwrites current settings.
                          </small>
                        </label>
                        <textarea
                          id={`${id}-import-json`}
                          className="pp-setting-textarea"
                          aria-describedby={`${id}-import-json-desc`}
                          placeholder='{"schema":"pageprobe.settings","version":1,...}'
                          rows={3}
                          value={importDraft}
                          onChange={(event) => setImportDraft(event.currentTarget.value)}
                        />
                        <div className="pp-setting-actions">
                          <button
                            type="button"
                            className="pp-setting-action-btn"
                            onClick={() => handleApplyImport(importDraft)}
                          >
                            Apply JSON
                          </button>
                        </div>
                        {feedback && (
                          <p
                            className="pp-settings-feedback"
                            data-tone={feedback.tone}
                            role={feedback.tone === "error" ? "alert" : "status"}
                          >
                            {feedback.message}
                          </p>
                        )}
                      </div>
                    </SettingsGroup>
                    <SettingsGroup title="Development bridge" icon={PlugIcon}>
                      <IntegrationStatus label="Local bridge" active={integrations.bridgeConfigured}>
                        {integrations.bridgeConfigured ? "Configured" : "Not configured"}
                      </IntegrationStatus>
                      <IntegrationStatus label="Console errors" active={integrations.consoleErrors}>
                        {integrations.consoleErrors ? "On" : "Off"}
                      </IntegrationStatus>
                      <IntegrationStatus label="Failed requests" active={integrations.fetchFailures}>
                        {integrations.fetchFailures ? "On" : "Off"}
                      </IntegrationStatus>
                    </SettingsGroup>
                    {(sessionStatus || unresolvedAnnotations.length > 0 || onDeleteSession) && (
                      <SettingsGroup title="Session" label="Session persistence" icon={FloppyDiskIcon}>
                        {sessionStatus && (
                          <>
                            <IntegrationStatus
                              label="Persistence"
                              active={sessionStatus.storageStatus === "ready"}
                              tone={
                                sessionStatus.storageStatus === "unavailable" || sessionStatus.storageStatus === "error"
                                  ? "warning"
                                  : undefined
                              }
                            >
                              {sessionStorageLabel(sessionStatus.storageStatus)}
                            </IntegrationStatus>
                            {sessionStatus.errorMessage && (
                              <p className="pp-session-error" role="alert">
                                {sessionStatus.errorMessage}
                              </p>
                            )}
                          </>
                        )}
                        {unresolvedAnnotations.length > 0 && (
                          <ul className="pp-session-unresolved-list" aria-label="Unresolved annotations">
                            {unresolvedAnnotations.map((entry) => {
                              const label = unresolvedEntryLabel(entry);
                              return (
                                <li key={entry.annotation.id} className="pp-session-unresolved-item">
                                  <span className="pp-session-unresolved-copy">
                                    <span className="pp-session-unresolved-title">
                                      <span className="pp-clear-item-number">#{entry.annotation.number}</span>
                                      <span className="pp-session-unresolved-label" title={label}>{label}</span>
                                      <span className="pp-clear-item-badge" data-tone="warning">
                                        {entry.state.status === "unresolved"
                                          ? "Unresolved"
                                          : `Partial ${entry.state.resolvedCount}/${entry.state.totalCount}`}
                                      </span>
                                    </span>
                                    <span className="pp-session-unresolved-comment" title={entry.annotation.comment}>
                                      {entry.annotation.comment}
                                    </span>
                                  </span>
                                  {onOpenAnnotation && (
                                    <button
                                      type="button"
                                      className="pp-setting-action-btn"
                                      onClick={() => {
                                        onOpenAnnotation(entry.annotation);
                                        onClose(false);
                                      }}
                                    >
                                      Open
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {onDeleteSession && (
                          <div className="pp-setting-actions">
                            <button
                              type="button"
                              className="pp-setting-action-btn"
                              data-destructive="true"
                              disabled={annotationCount === 0 && (!sessionStatus || !sessionStatus.enabled)}
                              onClick={onDeleteSession}
                            >
                              Delete session
                            </button>
                          </div>
                        )}
                      </SettingsGroup>
                    )}
                  </>
                )
              )}
            </motion.div>
          ))}
        </div>
        <footer className="pp-settings-footer">
          <button type="button" className="pp-settings-reset" aria-label="Reset settings to defaults" onClick={handleReset}>
            <HugeiconsIcon icon={RotateLeft01Icon} aria-hidden="true" />Reset defaults
          </button>
          <span
            className="pp-settings-footer-note"
            data-tone={footerFeedback?.tone}
            role={footerFeedback ? (footerFeedback.tone === "error" ? "alert" : "status") : undefined}
            title={footerNote}
          >
            {footerNote}
          </span>
        </footer>
      </motion.div>
    </section>
  );
}
