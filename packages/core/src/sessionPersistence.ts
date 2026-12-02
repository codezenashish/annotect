import { MAX_SNAPSHOT_TEXT_LENGTH, type ElementSnapshot } from "@annotect/protocol";
import {
  ANNOTATION_SCHEMA_VERSION,
  parseSerializedAnnotations,
  serializeAnnotations,
  type AnnotationElementReference,
  type AnnotationPriority,
  type AnnotationRecord,
  type ElementLocator,
  type RelativeSelectionRect,
  type SerializedAnnotationStore,
} from "./annotations.js";
import { isSensitiveReference, redactSensitiveText, sanitizeComponentMetadata } from "./feedbackExport.js";

export const SESSION_PERSISTENCE_SCHEMA_VERSION = 1;
export const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_PERSISTED_ANNOTATIONS = 200;
export const MAX_PERSISTED_SESSION_BYTES = 256 * 1024;
export const MAX_PERSISTED_SESSIONS = 10;
export const PERSISTED_ANNOTATION_KEY_PREFIX = "annotect.annotations.v1";
export const PERSISTED_SESSION_ID_KEY_PREFIX = "annotect.session.v1";

export interface StorageLike {
  readonly length?: number;
  key?(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistedAnnotationSession {
  readonly schemaVersion: typeof SESSION_PERSISTENCE_SCHEMA_VERSION;
  readonly projectId: string;
  readonly sessionId: string;
  readonly savedAt: number;
  readonly expiresAt: number;
  readonly store: SerializedAnnotationStore;
}

export type SessionPersistenceLoadStatus =
  | "restored"
  | "empty"
  | "expired"
  | "corrupt"
  | "incompatible"
  | "unavailable";

export interface SessionPersistenceLoadResult {
  readonly status: SessionPersistenceLoadStatus;
  readonly annotations: readonly AnnotationRecord[];
  readonly migrated: boolean;
  readonly reason?: string;
}

export type SessionPersistenceSaveResult =
  | {
      readonly ok: true;
      readonly bytes: number;
      readonly count: number;
      readonly trimmed: boolean;
    }
  | {
      readonly ok: false;
      readonly quotaExceeded: boolean;
      readonly reason: string;
    };

export interface SessionPersistenceClearResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface AnnotationSessionPersistenceOptions {
  readonly projectId?: string;
  readonly sessionId?: string;
  readonly ttlMs?: number;
  readonly maxAnnotations?: number;
  readonly maxBytes?: number;
  readonly maxSessions?: number;
  readonly storage?: StorageLike | null;
  readonly sessionStorage?: StorageLike | null;
  readonly now?: () => number;
  readonly createSessionId?: () => string;
}

export interface AnnotationSessionPersistence {
  readonly projectId: string;
  readonly sessionId: string;
  readonly storageKey: string;
  load(): SessionPersistenceLoadResult;
  save(annotations: readonly AnnotationRecord[]): SessionPersistenceSaveResult;
  clear(): SessionPersistenceClearResult;
}

type SnapshotRetentionMode = "full" | "compact" | "omit";

const controlCharsPattern = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
let fallbackSessionCounter = 0;

function fnv1aHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function defaultCreateSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID().slice(0, 12);
  }
  fallbackSessionCounter += 1;
  return `${Date.now().toString(36)}-${fallbackSessionCounter.toString(36)}`;
}

export function sanitizeScopeSegment(value: string, fallback = "default"): string {
  const trimmed = value.replace(controlCharsPattern, "").trim().toLowerCase();
  if (!trimmed) return fallback;
  const slug = trimmed.replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  if (!slug) return `${fallback}-${fnv1aHash(trimmed)}`;
  if (slug.length <= 48) return slug;
  return `${slug.slice(0, 39)}-${fnv1aHash(trimmed)}`;
}

function readBrowserStorage(kind: "localStorage" | "sessionStorage"): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window[kind] ?? null;
  } catch {
    return null;
  }
}

/** Resolves a deterministic, credential-free project identifier for session scoping. */
export function resolveProjectId(explicitProjectId?: string): string {
  if (explicitProjectId !== undefined && explicitProjectId.trim()) {
    return sanitizeScopeSegment(explicitProjectId, "default");
  }
  if (typeof window !== "undefined") {
    try {
      const origin = window.location?.origin;
      if (origin && origin !== "null") {
        return sanitizeScopeSegment(origin, "default");
      }
      const pathname = window.location?.pathname;
      if (pathname) {
        return sanitizeScopeSegment(`local-${pathname}`, "default");
      }
    } catch {
      // Ignore restricted window.location access.
    }
  }
  return "default";
}

/**
 * Resolves a tab/session identifier scoped to the project.
 * Reuses `sessionStorage` so browser reloads keep restoring the active session's annotations.
 */
export function resolveSessionId(options: {
  projectId: string;
  sessionId?: string;
  sessionStorage?: StorageLike | null;
  createSessionId?: () => string;
}): string {
  if (options.sessionId !== undefined && options.sessionId.trim()) {
    return sanitizeScopeSegment(options.sessionId, "default");
  }

  const sessionStorage =
    options.sessionStorage !== undefined ? options.sessionStorage : readBrowserStorage("sessionStorage");
  const key = `${PERSISTED_SESSION_ID_KEY_PREFIX}:${options.projectId}`;

  if (sessionStorage) {
    try {
      const existing = sessionStorage.getItem(key);
      if (existing?.trim()) {
        return sanitizeScopeSegment(existing, "default");
      }
    } catch {
      // Storage access denied; fall through to generated ephemeral session id.
    }
  }

  const generated = sanitizeScopeSegment(
    (options.createSessionId ?? defaultCreateSessionId)(),
    "session",
  );

  if (sessionStorage) {
    try {
      sessionStorage.setItem(key, generated);
    } catch {
      // Ignore denied sessionStorage writes.
    }
  }

  return generated;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripControlChars(value: string): string {
  return value.replace(controlCharsPattern, "");
}

function roundNumber(value: number): number {
  return Math.round(value * 100) / 100;
}

function sanitizeRect(
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | undefined,
): RelativeSelectionRect | undefined {
  if (!rect) return undefined;
  if (
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height)
  ) {
    return undefined;
  }
  return {
    x: roundNumber(rect.x),
    y: roundNumber(rect.y),
    width: roundNumber(rect.width),
    height: roundNumber(rect.height),
  };
}

function sanitizeLocator(locator: ElementLocator, sensitive: boolean): ElementLocator {
  const tagName = stripControlChars(locator.tagName).trim().toLowerCase().slice(0, 128) || "element";
  const selector = redactSensitiveText(locator.selector, { singleLine: true }).slice(0, 512) || tagName;
  const shadowPath = locator.shadowPath
    ?.map((entry) => redactSensitiveText(entry, { singleLine: true }).slice(0, 512))
    .filter(Boolean);
  const id = !sensitive && locator.id
    ? redactSensitiveText(locator.id, { singleLine: true }).slice(0, 256) || undefined
    : undefined;

  return {
    selector,
    ...(shadowPath && shadowPath.length > 0 ? { shadowPath } : {}),
    tagName,
    ...(id ? { id } : {}),
  };
}

function sanitizeComputedStyles(
  styles: Readonly<Record<string, string>> | undefined,
): Record<string, string> {
  if (!styles) return {};
  const cleaned: Record<string, string> = {};
  for (const [key, raw] of Object.entries(styles)) {
    if (typeof raw !== "string") continue;
    const safeKey = stripControlChars(key).trim().slice(0, 64);
    const safeValue = redactSensitiveText(raw, { singleLine: true }).slice(0, 256);
    if (safeKey && safeValue) cleaned[safeKey] = safeValue;
  }
  return cleaned;
}

function sanitizeSnapshot(
  snapshot: ElementSnapshot | undefined,
  sensitive: boolean,
  mode: SnapshotRetentionMode,
): ElementSnapshot | undefined {
  if (!snapshot || mode === "omit") return undefined;
  const boundingRect = sanitizeRect(snapshot.boundingRect) ?? { x: 0, y: 0, width: 0, height: 0 };
  const htmlTagName = stripControlChars(snapshot.htmlTagName).trim().toLowerCase().slice(0, 128) || "element";
  const id = !sensitive && snapshot.id
    ? redactSensitiveText(snapshot.id, { singleLine: true }).slice(0, 256) || undefined
    : undefined;
  const cssClassName = !sensitive && snapshot.cssClassName
    ? redactSensitiveText(snapshot.cssClassName, { singleLine: true }).slice(0, 1024) || undefined
    : undefined;
  const textContent =
    mode === "full" && !sensitive && snapshot.textContent
      ? redactSensitiveText(snapshot.textContent, { singleLine: true }).slice(0, MAX_SNAPSHOT_TEXT_LENGTH) || undefined
      : undefined;
  const computedStyles =
    mode === "full" && !sensitive
      ? sanitizeComputedStyles(snapshot.computedStyles)
      : {};

  return {
    htmlTagName,
    ...(id ? { id } : {}),
    ...(cssClassName ? { cssClassName } : {}),
    ...(textContent ? { textContent } : {}),
    boundingRect,
    computedStyles,
  };
}

/**
 * Strips raw DOM nodes, unallowlisted fields, credentials, and sensitive control metadata
 * before writing an annotation record to local storage.
 */
export function sanitizeAnnotationForPersistence(
  record: AnnotationRecord,
  options: { readonly snapshotMode?: SnapshotRetentionMode } = {},
): AnnotationRecord {
  const mode = options.snapshotMode ?? "full";
  const comment = redactSensitiveText(record.comment).trim() || "[REDACTED]";
  const groupName = record.groupName
    ? redactSensitiveText(record.groupName, { singleLine: true }).slice(0, 120) || undefined
    : undefined;

  const elements: AnnotationElementReference[] = record.elements.map((reference, index) => {
    const sensitive = isSensitiveReference(reference);
    const locator = sanitizeLocator(reference.locator, sensitive);
    const label = redactSensitiveText(reference.label, { singleLine: true }).slice(0, 512) || locator.tagName;
    const refKey = stripControlChars(reference.refKey).trim().slice(0, 128) || `ref-${index + 1}`;
    const snapshot = sanitizeSnapshot(reference.snapshot, sensitive, mode);
    const relativeRect = sanitizeRect(reference.relativeRect);
    const component = !sensitive && mode !== "omit" ? sanitizeComponentMetadata(reference.component) : undefined;

    return {
      refKey,
      label,
      locator,
      ...(snapshot ? { snapshot } : {}),
      ...(relativeRect ? { relativeRect } : {}),
      ...(component ? { component } : {}),
    };
  });

  return {
    id: stripControlChars(record.id).trim().slice(0, 128),
    number: record.number,
    kind: record.kind,
    comment,
    ...(groupName !== undefined ? { groupName } : {}),
    ...(record.priority !== undefined ? { priority: record.priority } : {}),
    ...(record.hidden ? { hidden: true } : {}),
    ...(record.screenshot?.status === "unavailable" ? { screenshot: { status: "unavailable" } } : {}),
    elements,
    createdAt: Number.isFinite(record.createdAt) ? record.createdAt : 0,
    updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : Number.isFinite(record.createdAt) ? record.createdAt : 0,
  };
}

function measureUtf8Bytes(text: string): number {
  if (typeof TextEncoder === "function") {
    return new TextEncoder().encode(text).length;
  }
  return text.length * 2;
}

function isQuotaExceededError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: unknown; code?: unknown; message?: unknown };
  if (candidate.name === "QuotaExceededError" || candidate.name === "NS_ERROR_DOM_QUOTA_REACHED") {
    return true;
  }
  if (candidate.code === 22 || candidate.code === 1014) {
    return true;
  }
  if (typeof candidate.message === "string" && /quota/i.test(candidate.message)) {
    return true;
  }
  return false;
}

function formatErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function normalizeLegacyAnnotation(raw: unknown, index: number): unknown {
  if (!isPlainRecord(raw)) return raw;

  const rawKind = raw.kind === "group" ? "area" : raw.kind === "node" ? "element" : raw.kind;
  const rawPriority = raw.priority === "normal" ? "medium" : raw.priority;
  const createdAt = typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) ? raw.createdAt : 0;
  const updatedAt =
    typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  const elements = Array.isArray(raw.elements)
    ? raw.elements.map((item, elemIndex) => {
        if (!isPlainRecord(item)) return item;
        const locator =
          typeof item.locator === "string"
            ? { selector: item.locator, tagName: "element" }
            : item.locator;
        const refKey =
          typeof item.refKey === "string" && item.refKey ? item.refKey : `legacy-${index + 1}-${elemIndex + 1}`;
        const label =
          typeof item.label === "string" && item.label
            ? item.label
            : isPlainRecord(locator) && typeof locator.selector === "string"
              ? locator.selector
              : "element";
        return {
          ...item,
          refKey,
          label,
          locator,
        };
      })
    : raw.elements;

  return {
    id: raw.id,
    number: raw.number,
    kind: rawKind,
    comment: raw.comment,
    ...(raw.groupName !== undefined ? { groupName: raw.groupName } : {}),
    ...(rawPriority !== undefined ? { priority: rawPriority as AnnotationPriority } : {}),
    ...(typeof raw.hidden === "boolean" ? { hidden: raw.hidden } : {}),
    ...(raw.screenshot !== undefined ? { screenshot: raw.screenshot } : {}),
    elements,
    createdAt,
    updatedAt,
  };
}

export type MigratedSessionResult =
  | {
      readonly ok: true;
      readonly session: PersistedAnnotationSession;
      readonly migrated: boolean;
      readonly expired: boolean;
    }
  | {
      readonly ok: false;
      readonly status: "incompatible" | "corrupt";
      readonly reason: string;
    };

/**
 * Validates and safely migrates persisted v0/legacy or current v1 payloads into a scoped session envelope.
 * Future or unrecognized schema versions are rejected without guessing.
 */
export function migratePersistedSession(
  rawPayload: unknown,
  options: {
    readonly expectedProjectId: string;
    readonly expectedSessionId: string;
    readonly now?: () => number;
    readonly defaultTtlMs?: number;
  },
): MigratedSessionResult {
  const now = options.now ?? (() => Date.now());
  const defaultTtlMs = Math.max(1000, options.defaultTtlMs ?? DEFAULT_SESSION_TTL_MS);

  if (!isPlainRecord(rawPayload)) {
    return { ok: false, status: "corrupt", reason: "Persisted session is not an object." };
  }

  // Case 1: Current or versioned envelope ({ schemaVersion, store, ... }).
  if ("schemaVersion" in rawPayload) {
    const version = rawPayload.schemaVersion;
    if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
      return { ok: false, status: "corrupt", reason: "Invalid persistence schemaVersion." };
    }
    if (version > SESSION_PERSISTENCE_SCHEMA_VERSION) {
      return {
        ok: false,
        status: "incompatible",
        reason: `Unsupported future persistence schema v${version}.`,
      };
    }

    if (version === SESSION_PERSISTENCE_SCHEMA_VERSION) {
      if (
        typeof rawPayload.projectId !== "string" ||
        typeof rawPayload.sessionId !== "string" ||
        typeof rawPayload.savedAt !== "number" ||
        !Number.isFinite(rawPayload.savedAt) ||
        typeof rawPayload.expiresAt !== "number" ||
        !Number.isFinite(rawPayload.expiresAt)
      ) {
        return { ok: false, status: "corrupt", reason: "Corrupt v1 session metadata." };
      }

      if (
        rawPayload.projectId !== options.expectedProjectId ||
        rawPayload.sessionId !== options.expectedSessionId
      ) {
        return { ok: false, status: "incompatible", reason: "Session scope mismatch." };
      }

      if (now() >= rawPayload.expiresAt) {
        return {
          ok: true,
          migrated: false,
          expired: true,
          session: {
            schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
            projectId: rawPayload.projectId,
            sessionId: rawPayload.sessionId,
            savedAt: rawPayload.savedAt,
            expiresAt: rawPayload.expiresAt,
            store: { version: ANNOTATION_SCHEMA_VERSION, annotations: [] },
          },
        };
      }

      if (isPlainRecord(rawPayload.store) && typeof rawPayload.store.version === "number" && rawPayload.store.version > ANNOTATION_SCHEMA_VERSION) {
        return {
          ok: false,
          status: "incompatible",
          reason: `Unsupported annotation store schema v${rawPayload.store.version}.`,
        };
      }

      try {
        const parsedStore = parseSerializedAnnotations(rawPayload.store);
        const sanitized = parseSerializedAnnotations(
          serializeAnnotations(parsedStore.annotations.map((item) => sanitizeAnnotationForPersistence(item))),
        );
        return {
          ok: true,
          migrated: false,
          expired: false,
          session: {
            schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
            projectId: rawPayload.projectId,
            sessionId: rawPayload.sessionId,
            savedAt: rawPayload.savedAt,
            expiresAt: rawPayload.expiresAt,
            store: sanitized,
          },
        };
      } catch (error) {
        return { ok: false, status: "corrupt", reason: formatErrorMessage(error, "Corrupt v1 annotations.") };
      }
    }

    // Migrate v0 envelope.
    if (
      (typeof rawPayload.projectId === "string" && rawPayload.projectId !== options.expectedProjectId) ||
      (typeof rawPayload.sessionId === "string" && rawPayload.sessionId !== options.expectedSessionId)
    ) {
      return { ok: false, status: "incompatible", reason: "Legacy session scope mismatch." };
    }

    const timestamp = now();
    const savedAt =
      typeof rawPayload.savedAt === "number" && Number.isFinite(rawPayload.savedAt)
        ? rawPayload.savedAt
        : timestamp;
    const expiresAt =
      typeof rawPayload.expiresAt === "number" && Number.isFinite(rawPayload.expiresAt)
        ? rawPayload.expiresAt
        : savedAt + defaultTtlMs;

    if (timestamp >= expiresAt) {
      return {
        ok: true,
        migrated: true,
        expired: true,
        session: {
          schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
          projectId: options.expectedProjectId,
          sessionId: options.expectedSessionId,
          savedAt,
          expiresAt,
          store: { version: ANNOTATION_SCHEMA_VERSION, annotations: [] },
        },
      };
    }

    const rawStore = isPlainRecord(rawPayload.store) ? rawPayload.store : rawPayload;
    if (!Array.isArray(rawStore.annotations)) {
      return { ok: false, status: "corrupt", reason: "Legacy v0 payload missing annotations list." };
    }

    try {
      const normalized = rawStore.annotations.map(normalizeLegacyAnnotation);
      const parsed = parseSerializedAnnotations({ version: ANNOTATION_SCHEMA_VERSION, annotations: normalized });
      const sanitized = parseSerializedAnnotations(
        serializeAnnotations(parsed.annotations.map((item) => sanitizeAnnotationForPersistence(item))),
      );
      return {
        ok: true,
        migrated: true,
        expired: false,
        session: {
          schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
          projectId: options.expectedProjectId,
          sessionId: options.expectedSessionId,
          savedAt,
          expiresAt,
          store: sanitized,
        },
      };
    } catch (error) {
      return { ok: false, status: "corrupt", reason: formatErrorMessage(error, "Corrupt legacy payload.") };
    }
  }

  // Case 2: Unwrapped bare SerializedAnnotationStore ({ version, annotations }).
  if ("version" in rawPayload && Array.isArray(rawPayload.annotations)) {
    const storeVersion = rawPayload.version;
    if (typeof storeVersion !== "number" || !Number.isInteger(storeVersion) || storeVersion < 0) {
      return { ok: false, status: "corrupt", reason: "Invalid legacy annotation store version." };
    }
    if (storeVersion > ANNOTATION_SCHEMA_VERSION) {
      return {
        ok: false,
        status: "incompatible",
        reason: `Unsupported annotation store schema v${storeVersion}.`,
      };
    }
    const timestamp = now();
    try {
      const normalized =
        storeVersion === ANNOTATION_SCHEMA_VERSION
          ? rawPayload.annotations
          : rawPayload.annotations.map(normalizeLegacyAnnotation);
      const parsed = parseSerializedAnnotations({ version: ANNOTATION_SCHEMA_VERSION, annotations: normalized });
      const sanitized = parseSerializedAnnotations(
        serializeAnnotations(parsed.annotations.map((item) => sanitizeAnnotationForPersistence(item))),
      );
      return {
        ok: true,
        migrated: true,
        expired: false,
        session: {
          schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
          projectId: options.expectedProjectId,
          sessionId: options.expectedSessionId,
          savedAt: timestamp,
          expiresAt: timestamp + defaultTtlMs,
          store: sanitized,
        },
      };
    } catch (error) {
      return { ok: false, status: "corrupt", reason: formatErrorMessage(error, "Corrupt legacy store.") };
    }
  }

  return { ok: false, status: "corrupt", reason: "Unrecognized persisted session payload." };
}

function listPersistedSessionEntries(storage: StorageLike, prefix: string): {
  key: string;
  savedAt: number;
  expiresAt: number;
  corrupt: boolean;
}[] {
  if (typeof storage.length !== "number" || typeof storage.key !== "function") {
    return [];
  }

  const keys: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    try {
      const key = storage.key(index);
      if (key && key.startsWith(`${prefix}:`)) keys.push(key);
    } catch {
      break;
    }
  }

  const entries: { key: string; savedAt: number; expiresAt: number; corrupt: boolean }[] = [];
  for (const key of keys) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed: unknown = JSON.parse(raw);
      if (!isPlainRecord(parsed)) {
        entries.push({ key, savedAt: 0, expiresAt: 0, corrupt: true });
        continue;
      }
      const savedAt = typeof parsed.savedAt === "number" && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0;
      const expiresAt = typeof parsed.expiresAt === "number" && Number.isFinite(parsed.expiresAt) ? parsed.expiresAt : Infinity;
      entries.push({ key, savedAt, expiresAt, corrupt: false });
    } catch {
      entries.push({ key, savedAt: 0, expiresAt: 0, corrupt: true });
    }
  }
  return entries;
}

/**
 * Creates a bounded, project-and-session-scoped local persistence controller for serialized annotations.
 */
export function createAnnotationSessionPersistence(
  options: AnnotationSessionPersistenceOptions = {},
): AnnotationSessionPersistence {
  const now = options.now ?? (() => Date.now());
  const projectId = resolveProjectId(options.projectId);
  const sessionId = resolveSessionId({
    projectId,
    sessionId: options.sessionId,
    sessionStorage: options.sessionStorage,
    createSessionId: options.createSessionId,
  });
  const ttlMs = Math.max(1000, Math.floor(options.ttlMs ?? DEFAULT_SESSION_TTL_MS));
  const maxAnnotations = Math.max(1, Math.floor(options.maxAnnotations ?? MAX_PERSISTED_ANNOTATIONS));
  const maxBytes = Math.max(1024, Math.floor(options.maxBytes ?? MAX_PERSISTED_SESSION_BYTES));
  const maxSessions = Math.max(1, Math.floor(options.maxSessions ?? MAX_PERSISTED_SESSIONS));
  const storage = options.storage !== undefined ? options.storage : readBrowserStorage("localStorage");
  const storageKey = `${PERSISTED_ANNOTATION_KEY_PREFIX}:${projectId}:${sessionId}`;

  function buildSerializedEnvelope(
    annotations: readonly AnnotationRecord[],
    timestamp: number,
  ): {
    envelope: PersistedAnnotationSession;
    json: string;
    bytes: number;
    trimmed: boolean;
  } | null {
    const capped =
      annotations.length > maxAnnotations ? annotations.slice(annotations.length - maxAnnotations) : annotations;
    let trimmed = capped.length < annotations.length;

    const modes: SnapshotRetentionMode[] = ["full", "compact", "omit"];
    for (const mode of modes) {
      const sanitized = capped.map((item) => sanitizeAnnotationForPersistence(item, { snapshotMode: mode }));
      const envelope: PersistedAnnotationSession = {
        schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
        projectId,
        sessionId,
        savedAt: timestamp,
        expiresAt: timestamp + ttlMs,
        store: serializeAnnotations(sanitized),
      };
      const json = JSON.stringify(envelope);
      const bytes = measureUtf8Bytes(json);
      if (bytes <= maxBytes) {
        return { envelope, json, bytes, trimmed: trimmed || mode !== "full" };
      }
    }

    // Even with snapshots omitted, drop oldest annotations until within byte budget.
    trimmed = true;
    const minimal = capped.map((item) => sanitizeAnnotationForPersistence(item, { snapshotMode: "omit" }));
    for (let start = 1; start < minimal.length; start++) {
      const slice = minimal.slice(start);
      const envelope: PersistedAnnotationSession = {
        schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
        projectId,
        sessionId,
        savedAt: timestamp,
        expiresAt: timestamp + ttlMs,
        store: serializeAnnotations(slice),
      };
      const json = JSON.stringify(envelope);
      const bytes = measureUtf8Bytes(json);
      if (bytes <= maxBytes) {
        return { envelope, json, bytes, trimmed: true };
      }
    }

    return null;
  }

  function pruneExpiredAndExcessSessions(timestamp: number, evictAllOthers = false) {
    if (!storage) return;
    const entries = listPersistedSessionEntries(storage, PERSISTED_ANNOTATION_KEY_PREFIX);
    const activeOthers: { key: string; savedAt: number }[] = [];

    for (const entry of entries) {
      if (entry.key === storageKey) continue;
      if (evictAllOthers || entry.corrupt || timestamp >= entry.expiresAt) {
        try {
          storage.removeItem(entry.key);
        } catch {
          // Ignore individual deletion failure during pruning.
        }
      } else {
        activeOthers.push({ key: entry.key, savedAt: entry.savedAt });
      }
    }

    if (!evictAllOthers && activeOthers.length >= maxSessions) {
      activeOthers.sort((a, b) => a.savedAt - b.savedAt);
      const toRemove = activeOthers.length - (maxSessions - 1);
      for (let index = 0; index < toRemove; index++) {
        try {
          storage.removeItem(activeOthers[index].key);
        } catch {
          // Ignore individual eviction failure.
        }
      }
    }
  }

  function clear(): SessionPersistenceClearResult {
    if (!storage) {
      return { ok: false, reason: "Local session storage is unavailable." };
    }
    try {
      storage.removeItem(storageKey);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        reason: formatErrorMessage(error, "Failed to delete persisted annotation session."),
      };
    }
  }

  function load(): SessionPersistenceLoadResult {
    if (!storage) {
      return {
        status: "unavailable",
        annotations: [],
        migrated: false,
        reason: "Local session storage is unavailable.",
      };
    }

    let raw: string | null;
    try {
      raw = storage.getItem(storageKey);
    } catch (error) {
      return {
        status: "unavailable",
        annotations: [],
        migrated: false,
        reason: formatErrorMessage(error, "Failed to read persisted annotation session."),
      };
    }

    if (!raw) {
      return { status: "empty", annotations: [], migrated: false };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      clear();
      return {
        status: "corrupt",
        annotations: [],
        migrated: false,
        reason: "Persisted session data was invalid JSON.",
      };
    }

    const migration = migratePersistedSession(parsedJson, {
      expectedProjectId: projectId,
      expectedSessionId: sessionId,
      now,
      defaultTtlMs: ttlMs,
    });

    if (!migration.ok) {
      if (migration.status === "corrupt") clear();
      return {
        status: migration.status,
        annotations: [],
        migrated: false,
        reason: migration.reason,
      };
    }

    if (migration.expired) {
      clear();
      return {
        status: "expired",
        annotations: [],
        migrated: migration.migrated,
        reason: "Persisted annotation session expired.",
      };
    }

    if (migration.migrated) {
      // Rewrite migrated session to v1 format opportunistically without throwing if storage is read-only.
      try {
        const json = JSON.stringify(migration.session);
        if (measureUtf8Bytes(json) <= maxBytes) {
          storage.setItem(storageKey, json);
        }
      } catch {
        // Ignore opportunistic rewrite failure; restored annotations remain valid in memory.
      }
    }

    return {
      status: "restored",
      annotations: migration.session.store.annotations,
      migrated: migration.migrated,
    };
  }

  function buildCompactRetryJson(annotations: readonly AnnotationRecord[], timestamp: number): {
    json: string;
    bytes: number;
    count: number;
  } | null {
    const capped =
      annotations.length > maxAnnotations ? annotations.slice(annotations.length - maxAnnotations) : annotations;
    for (const mode of ["compact", "omit"] as const) {
      const sanitized = capped.map((item) => sanitizeAnnotationForPersistence(item, { snapshotMode: mode }));
      const envelope: PersistedAnnotationSession = {
        schemaVersion: SESSION_PERSISTENCE_SCHEMA_VERSION,
        projectId,
        sessionId,
        savedAt: timestamp,
        expiresAt: timestamp + ttlMs,
        store: serializeAnnotations(sanitized),
      };
      const json = JSON.stringify(envelope);
      const bytes = measureUtf8Bytes(json);
      if (bytes <= maxBytes) {
        return { json, bytes, count: envelope.store.annotations.length };
      }
    }
    return null;
  }

  function save(annotations: readonly AnnotationRecord[]): SessionPersistenceSaveResult {
    if (!storage) {
      return { ok: false, quotaExceeded: false, reason: "Local session storage is unavailable." };
    }

    if (annotations.length === 0) {
      const removed = clear();
      return removed.ok
        ? { ok: true, bytes: 0, count: 0, trimmed: false }
        : { ok: false, quotaExceeded: false, reason: removed.reason ?? "Failed to clear empty session." };
    }

    const timestamp = now();
    const built = buildSerializedEnvelope(annotations, timestamp);
    if (!built) {
      return {
        ok: false,
        quotaExceeded: false,
        reason: "Persisted annotations exceed maximum storage payload budget.",
      };
    }

    pruneExpiredAndExcessSessions(timestamp, false);

    try {
      storage.setItem(storageKey, built.json);
      return {
        ok: true,
        bytes: built.bytes,
        count: built.envelope.store.annotations.length,
        trimmed: built.trimmed,
      };
    } catch (firstError) {
      // Attempt recovery on quota/write errors by evicting older Annotect sessions and retrying compactly.
      pruneExpiredAndExcessSessions(timestamp, true);
      try {
        const retryPayload = buildCompactRetryJson(annotations, timestamp);
        const jsonToWrite = retryPayload?.json ?? built.json;
        const bytesToWrite = retryPayload?.bytes ?? built.bytes;
        const countToWrite = retryPayload?.count ?? built.envelope.store.annotations.length;
        storage.setItem(storageKey, jsonToWrite);
        return {
          ok: true,
          bytes: bytesToWrite,
          count: countToWrite,
          trimmed: true,
        };
      } catch (retryError) {
        const quotaExceeded = isQuotaExceededError(retryError) || isQuotaExceededError(firstError);
        return {
          ok: false,
          quotaExceeded,
          reason: quotaExceeded
            ? "Browser storage quota exceeded; annotations remain active in memory."
            : formatErrorMessage(retryError, "Failed to persist annotations locally."),
        };
      }
    }
  }

  return {
    projectId,
    sessionId,
    storageKey,
    load,
    save,
    clear,
  };
}
