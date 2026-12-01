import {
  accentOptions,
  type ContextDetailLevel,
  type InspectShortcut,
  type ProbeAccent,
  type ProbePreferences,
  type ProbeTheme,
} from "./pageProbeAppearance.js";
import type { ToolbarPosition } from "./toolbarPosition.js";

export const SETTINGS_STORAGE_SCHEMA = "pageprobe.settings";
export const SETTINGS_STORAGE_SCHEMA_VERSION = 1;
export const MAX_SETTINGS_JSON_BYTES = 32_768;
export const MAX_EXPORT_TEMPLATE_LENGTH = 4_000;

export const CONTEXT_DETAIL_OPTIONS: readonly { value: ContextDetailLevel; label: string }[] = [
  { value: "compact", label: "Compact" },
  { value: "standard", label: "Standard" },
  { value: "detailed", label: "Detailed" },
];

export const INSPECT_SHORTCUT_OPTIONS: readonly { value: InspectShortcut; label: string }[] = [
  { value: "Alt+Shift+I", label: "Alt+Shift+I" },
  { value: "Alt+Shift+P", label: "Alt+Shift+P" },
  { value: "Alt+Shift+V", label: "Alt+Shift+V" },
  { value: "off", label: "Disabled" },
];

export const DEFAULT_PROBE_PREFERENCES: Readonly<Required<ProbePreferences>> = Object.freeze({
  theme: "system",
  accent: "Azure",
  showOutline: true,
  showTooltip: true,
  contextDetail: "standard",
  animationScope: "page",
  pauseVideos: true,
  exportFormat: "markdown",
  exportDetail: "compact",
  exportTemplate: "",
  inspectShortcut: "Alt+Shift+I",
});

export interface SettingsDocument {
  readonly schema: typeof SETTINGS_STORAGE_SCHEMA;
  readonly version: typeof SETTINGS_STORAGE_SCHEMA_VERSION;
  readonly exportedAt: string;
  readonly project: string;
  readonly preferences: Required<ProbePreferences>;
  readonly toolbarPosition?: ToolbarPosition;
}

export type SettingsImportResult =
  | {
      readonly ok: true;
      readonly preferences: Required<ProbePreferences>;
      readonly toolbarPosition?: ToolbarPosition;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

const VALID_THEMES = new Set<ProbeTheme>(["system", "light", "dark"]);
const VALID_ACCENTS = new Set<ProbeAccent>(accentOptions.map((item) => item.name));
const VALID_CONTEXT_DETAILS = new Set<ContextDetailLevel>(["compact", "standard", "detailed"]);
const VALID_ANIMATION_SCOPES = new Set(["page", "selection"] as const);
const VALID_EXPORT_FORMATS = new Set(["markdown", "json"] as const);
const VALID_SHORTCUTS = new Set<InspectShortcut>(["Alt+Shift+I", "Alt+Shift+P", "Alt+Shift+V", "off"]);

const ALLOWED_PREFERENCE_KEYS = new Set<string>([
  "theme",
  "accent",
  "showOutline",
  "showTooltip",
  "contextDetail",
  "animationScope",
  "pauseVideos",
  "exportFormat",
  "exportDetail",
  "exportTemplate",
  "inspectShortcut",
]);

const ALLOWED_DOCUMENT_KEYS = new Set<string>([
  "schema",
  "version",
  "exportedAt",
  "project",
  "preferences",
  "toolbarPosition",
]);

const FORBIDDEN_KEYS = new Set<string>(["__proto__", "constructor", "prototype"]);
const DISALLOWED_TEMPLATE_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const SETTINGS_KEY_PREFIX = "pageprobe.settings.v1.";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}

function hasUnsafeStructure(value: unknown, depth = 0): boolean {
  if (depth > 6) return true;
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((entry) => hasUnsafeStructure(entry, depth + 1));
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) return true;
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasUnsafeStructure((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function sanitizeTemplate(value: string): string {
  return value.replace(DISALLOWED_TEMPLATE_CONTROL_CHARS, "").slice(0, MAX_EXPORT_TEMPLATE_LENGTH);
}

export function normalizePreferences(
  input: Partial<ProbePreferences> = {},
): Required<ProbePreferences> {
  const theme = VALID_THEMES.has(input.theme as ProbeTheme) ? (input.theme as ProbeTheme) : DEFAULT_PROBE_PREFERENCES.theme;
  const accent = VALID_ACCENTS.has(input.accent as ProbeAccent) ? (input.accent as ProbeAccent) : DEFAULT_PROBE_PREFERENCES.accent;
  const showOutline = typeof input.showOutline === "boolean" ? input.showOutline : DEFAULT_PROBE_PREFERENCES.showOutline;
  const showTooltip = typeof input.showTooltip === "boolean" ? input.showTooltip : DEFAULT_PROBE_PREFERENCES.showTooltip;
  const contextDetail = VALID_CONTEXT_DETAILS.has(input.contextDetail as ContextDetailLevel)
    ? (input.contextDetail as ContextDetailLevel)
    : DEFAULT_PROBE_PREFERENCES.contextDetail;
  const animationScope = VALID_ANIMATION_SCOPES.has(input.animationScope as "page" | "selection")
    ? (input.animationScope as "page" | "selection")
    : DEFAULT_PROBE_PREFERENCES.animationScope;
  const pauseVideos = typeof input.pauseVideos === "boolean" ? input.pauseVideos : DEFAULT_PROBE_PREFERENCES.pauseVideos;
  const exportFormat = VALID_EXPORT_FORMATS.has(input.exportFormat as "markdown" | "json")
    ? (input.exportFormat as "markdown" | "json")
    : DEFAULT_PROBE_PREFERENCES.exportFormat;
  const exportDetail = input.exportDetail === "compact" || input.exportDetail === "detailed"
    ? input.exportDetail
    : input.contextDetail === "detailed" ? "detailed" : DEFAULT_PROBE_PREFERENCES.exportDetail;
  const exportTemplate = typeof input.exportTemplate === "string"
    ? sanitizeTemplate(input.exportTemplate)
    : DEFAULT_PROBE_PREFERENCES.exportTemplate;
  const inspectShortcut = VALID_SHORTCUTS.has(input.inspectShortcut as InspectShortcut)
    ? (input.inspectShortcut as InspectShortcut)
    : DEFAULT_PROBE_PREFERENCES.inspectShortcut;

  return {
    theme,
    accent,
    showOutline,
    showTooltip,
    contextDetail,
    animationScope,
    pauseVideos,
    exportFormat,
    exportDetail,
    exportTemplate,
    inspectShortcut,
  };
}

function validatePreferencesCandidate(
  raw: unknown,
  { requireCoreFields }: { requireCoreFields: boolean },
): { ok: true; preferences: Required<ProbePreferences> } | { ok: false; error: string } {
  if (!isPlainRecord(raw)) {
    return { ok: false, error: "Preferences must be a plain JSON object." };
  }

  const keys = Object.getOwnPropertyNames(raw);
  if (keys.length === 0) {
    return { ok: false, error: "Preferences object cannot be empty." };
  }

  for (const key of keys) {
    if (FORBIDDEN_KEYS.has(key) || !ALLOWED_PREFERENCE_KEYS.has(key)) {
      return { ok: false, error: `Unsupported preference field: ${key}.` };
    }
  }

  if (requireCoreFields) {
    for (const requiredKey of ["theme", "accent", "showOutline", "showTooltip"] as const) {
      if (!Object.prototype.hasOwnProperty.call(raw, requiredKey)) {
        return { ok: false, error: `Missing required preference field: ${requiredKey}.` };
      }
    }
  }

  if (raw.theme !== undefined && !VALID_THEMES.has(raw.theme as ProbeTheme)) {
    return { ok: false, error: "Invalid theme value." };
  }
  if (raw.accent !== undefined && !VALID_ACCENTS.has(raw.accent as ProbeAccent)) {
    return { ok: false, error: "Invalid accent value." };
  }
  if (raw.showOutline !== undefined && typeof raw.showOutline !== "boolean") {
    return { ok: false, error: "Invalid showOutline value." };
  }
  if (raw.showTooltip !== undefined && typeof raw.showTooltip !== "boolean") {
    return { ok: false, error: "Invalid showTooltip value." };
  }
  if (raw.contextDetail !== undefined && !VALID_CONTEXT_DETAILS.has(raw.contextDetail as ContextDetailLevel)) {
    return { ok: false, error: "Invalid contextDetail value." };
  }
  if (raw.animationScope !== undefined && !VALID_ANIMATION_SCOPES.has(raw.animationScope as "page" | "selection")) {
    return { ok: false, error: "Invalid animationScope value." };
  }
  if (raw.pauseVideos !== undefined && typeof raw.pauseVideos !== "boolean") {
    return { ok: false, error: "Invalid pauseVideos value." };
  }
  if (raw.exportFormat !== undefined && !VALID_EXPORT_FORMATS.has(raw.exportFormat as "markdown" | "json")) {
    return { ok: false, error: "Invalid exportFormat value." };
  }
  if (raw.exportDetail !== undefined && raw.exportDetail !== "compact" && raw.exportDetail !== "detailed") {
    return { ok: false, error: "Invalid exportDetail value." };
  }
  if (raw.exportTemplate !== undefined) {
    if (typeof raw.exportTemplate !== "string") {
      return { ok: false, error: "Invalid exportTemplate value." };
    }
    if (raw.exportTemplate.length > MAX_EXPORT_TEMPLATE_LENGTH) {
      return { ok: false, error: `exportTemplate exceeds ${MAX_EXPORT_TEMPLATE_LENGTH} characters.` };
    }
  }
  if (raw.inspectShortcut !== undefined && !VALID_SHORTCUTS.has(raw.inspectShortcut as InspectShortcut)) {
    return { ok: false, error: "Invalid inspectShortcut value." };
  }

  return {
    ok: true,
    preferences: normalizePreferences(raw as Partial<ProbePreferences>),
  };
}

function validateToolbarPositionCandidate(
  raw: unknown,
): { ok: true; position: ToolbarPosition } | { ok: false; error: string } {
  if (!isPlainRecord(raw)) {
    return { ok: false, error: "toolbarPosition must be a plain object." };
  }
  const keys = Object.getOwnPropertyNames(raw);
  if (keys.length !== 2 || !Object.prototype.hasOwnProperty.call(raw, "right") || !Object.prototype.hasOwnProperty.call(raw, "bottom")) {
    return { ok: false, error: "toolbarPosition must contain only numeric right and bottom offsets." };
  }
  const { right, bottom } = raw;
  if (
    typeof right !== "number" ||
    !Number.isFinite(right) ||
    right < 0 ||
    right > 100_000 ||
    typeof bottom !== "number" ||
    !Number.isFinite(bottom) ||
    bottom < 0 ||
    bottom > 100_000
  ) {
    return { ok: false, error: "toolbarPosition offsets must be finite non-negative numbers." };
  }
  return { ok: true, position: { right, bottom } };
}

export function resolveProjectScope(projectKey?: string): string {
  const trimmed = projectKey?.trim();
  if (trimmed) {
    return `project:${encodeURIComponent(trimmed.slice(0, 128))}`;
  }

  if (typeof window !== "undefined") {
    try {
      const origin = window.location?.origin;
      if (origin && origin !== "null") {
        return `origin:${encodeURIComponent(origin.slice(0, 128))}`;
      }
      const pathname = window.location?.pathname;
      if (pathname) {
        return `path:${encodeURIComponent(pathname.slice(0, 128))}`;
      }
    } catch {
      // Blocked location access falls back to default scope.
    }
  }

  return "default";
}

export function formatProjectLabel(projectKey?: string): string {
  const trimmed = projectKey?.trim();
  if (trimmed) return trimmed.slice(0, 64);

  if (typeof window !== "undefined") {
    try {
      const origin = window.location?.origin;
      if (origin && origin !== "null") return origin.slice(0, 64);
      const pathname = window.location?.pathname;
      if (pathname) return pathname.slice(0, 64);
    } catch {
      // Blocked location access falls back to local label.
    }
  }

  return "default";
}

export function getSettingsStorageKey(projectKey?: string): string {
  return `${SETTINGS_KEY_PREFIX}${resolveProjectScope(projectKey)}`;
}

export function readStoredPreferences(projectKey?: string): Required<ProbePreferences> {
  if (typeof window === "undefined") {
    return { ...DEFAULT_PROBE_PREFERENCES };
  }

  try {
    const raw = window.localStorage.getItem(getSettingsStorageKey(projectKey));
    if (!raw || raw.length > MAX_SETTINGS_JSON_BYTES) {
      return { ...DEFAULT_PROBE_PREFERENCES };
    }
    const parsed: unknown = JSON.parse(raw);
    if (hasUnsafeStructure(parsed) || !isPlainRecord(parsed)) {
      return { ...DEFAULT_PROBE_PREFERENCES };
    }
    if (parsed.schema !== SETTINGS_STORAGE_SCHEMA || parsed.version !== SETTINGS_STORAGE_SCHEMA_VERSION) {
      return { ...DEFAULT_PROBE_PREFERENCES };
    }
    const validated = validatePreferencesCandidate(parsed.preferences, { requireCoreFields: true });
    return validated.ok ? validated.preferences : { ...DEFAULT_PROBE_PREFERENCES };
  } catch {
    return { ...DEFAULT_PROBE_PREFERENCES };
  }
}

export function saveStoredPreferences(preferences: ProbePreferences, projectKey?: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const normalized = normalizePreferences(preferences);
    const payload = JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: SETTINGS_STORAGE_SCHEMA_VERSION,
      preferences: normalized,
    });
    if (payload.length > MAX_SETTINGS_JSON_BYTES) return false;
    window.localStorage.setItem(getSettingsStorageKey(projectKey), payload);
    return true;
  } catch {
    return false;
  }
}

export function clearStoredPreferences(projectKey?: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(getSettingsStorageKey(projectKey));
    return true;
  } catch {
    return false;
  }
}

export function exportSettingsJson(
  preferences: ProbePreferences,
  options: {
    toolbarPosition?: ToolbarPosition;
    projectKey?: string;
    now?: () => number;
  } = {},
): string {
  const now = options.now ?? (() => Date.now());
  const normalized = normalizePreferences(preferences);
  const validPosition = options.toolbarPosition && validateToolbarPositionCandidate(options.toolbarPosition);
  const document: SettingsDocument = {
    schema: SETTINGS_STORAGE_SCHEMA,
    version: SETTINGS_STORAGE_SCHEMA_VERSION,
    exportedAt: new Date(now()).toISOString(),
    project: formatProjectLabel(options.projectKey),
    preferences: normalized,
    ...(validPosition && validPosition.ok ? { toolbarPosition: validPosition.position } : {}),
  };
  return JSON.stringify(document, null, 2);
}

export function importSettingsJson(rawJson: string): SettingsImportResult {
  if (typeof rawJson !== "string") {
    return { ok: false, error: "Settings import must be JSON text." };
  }
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: "Paste or select a Visor settings JSON file." };
  }
  if (trimmed.length > MAX_SETTINGS_JSON_BYTES) {
    return { ok: false, error: `Settings JSON exceeds the ${MAX_SETTINGS_JSON_BYTES} byte limit.` };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "Invalid settings JSON syntax." };
  }

  if (hasUnsafeStructure(parsed) || !isPlainRecord(parsed)) {
    return { ok: false, error: "Settings JSON must be a plain object." };
  }

  for (const key of Object.getOwnPropertyNames(parsed)) {
    if (FORBIDDEN_KEYS.has(key) || !ALLOWED_DOCUMENT_KEYS.has(key)) {
      return { ok: false, error: `Unsupported top-level settings key: ${key}.` };
    }
  }

  if (parsed.schema !== SETTINGS_STORAGE_SCHEMA) {
    return { ok: false, error: `Unsupported settings schema (expected "${SETTINGS_STORAGE_SCHEMA}").` };
  }
  if (parsed.version !== SETTINGS_STORAGE_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported settings version (expected ${SETTINGS_STORAGE_SCHEMA_VERSION}).` };
  }
  if (parsed.exportedAt !== undefined && (typeof parsed.exportedAt !== "string" || Number.isNaN(Date.parse(parsed.exportedAt)))) {
    return { ok: false, error: "Invalid exportedAt timestamp." };
  }
  if (parsed.project !== undefined && (typeof parsed.project !== "string" || parsed.project.length > 256)) {
    return { ok: false, error: "Invalid project metadata." };
  }

  const validatedPrefs = validatePreferencesCandidate(parsed.preferences, { requireCoreFields: true });
  if (!validatedPrefs.ok) {
    return validatedPrefs;
  }

  let toolbarPosition: ToolbarPosition | undefined;
  if (parsed.toolbarPosition !== undefined) {
    const validatedPos = validateToolbarPositionCandidate(parsed.toolbarPosition);
    if (!validatedPos.ok) return validatedPos;
    toolbarPosition = validatedPos.position;
  }

  return {
    ok: true,
    preferences: validatedPrefs.preferences,
    ...(toolbarPosition ? { toolbarPosition } : {}),
  };
}

export function matchesInspectShortcut(
  event: Pick<KeyboardEvent, "altKey" | "shiftKey" | "ctrlKey" | "metaKey" | "code" | "key">,
  shortcut: InspectShortcut = DEFAULT_PROBE_PREFERENCES.inspectShortcut,
): boolean {
  if (shortcut === "off") return false;
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return false;

  const letter = shortcut.slice(-1).toLowerCase();
  const expectedCode = `Key${letter.toUpperCase()}`;
  return event.code === expectedCode || event.key.toLowerCase() === letter;
}
