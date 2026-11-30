import {
  MAX_DIAGNOSTIC_MESSAGE_LENGTH,
  MAX_DIAGNOSTIC_URL_LENGTH,
  MAX_SNAPSHOT_TEXT_LENGTH,
  type DiagnosticLog,
  type ElementSnapshot,
  type NetworkFailure,
} from "@pageprobe/protocol";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isString(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit;
}

function isOptionalString(value: unknown, limit: number) {
  return value === undefined || isString(value, limit);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isElementSnapshot(value: unknown): value is ElementSnapshot {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    "htmlTagName", "id", "cssClassName", "textContent", "boundingRect", "computedStyles",
  ])) return false;

  const { boundingRect: rect, computedStyles: styles } = value;
  return isString(value.htmlTagName, 128) && /^[a-z][a-z0-9_.:-]*$/i.test(value.htmlTagName) &&
    isOptionalString(value.id, 256) &&
    isOptionalString(value.cssClassName, 1024) &&
    isOptionalString(value.textContent, MAX_SNAPSHOT_TEXT_LENGTH) &&
    isRecord(rect) && hasOnlyKeys(rect, ["x", "y", "width", "height"]) &&
    isNumber(rect.x) && isNumber(rect.y) &&
    isNumber(rect.width) && rect.width >= 0 && isNumber(rect.height) && rect.height >= 0 &&
    isRecord(styles) && Object.keys(styles).length <= 32 &&
    Object.entries(styles).every(([key, style]) =>
      /^[a-z][a-zA-Z0-9-]{0,63}$/.test(key) && key !== "constructor" && isString(style, 512));
}

function isTimestamp(value: unknown) {
  return isNumber(value) && Number.isSafeInteger(value) && value >= 0;
}

export function isDiagnosticLog(value: unknown): value is DiagnosticLog {
  return isRecord(value) && hasOnlyKeys(value, ["level", "message", "timestamp"]) &&
    (value.level === "error" || value.level === "warn") &&
    isString(value.message, MAX_DIAGNOSTIC_MESSAGE_LENGTH) && isTimestamp(value.timestamp);
}

function isRedactedUrl(value: unknown) {
  if (!isString(value, MAX_DIAGNOSTIC_URL_LENGTH)) return false;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username && !url.password && !value.includes("?") && !value.includes("#") && url.href === value;
  } catch {
    return false;
  }
}

export function isNetworkFailure(value: unknown): value is NetworkFailure {
  return isRecord(value) && hasOnlyKeys(value, ["url", "method", "status", "message", "timestamp"]) &&
    isRedactedUrl(value.url) && isString(value.method, 32) && /^[A-Z0-9!#$%&'*+.^_`|~-]+$/.test(value.method) &&
    isString(value.message, MAX_DIAGNOSTIC_MESSAGE_LENGTH) && isTimestamp(value.timestamp) &&
    (value.status === undefined ||
      (isNumber(value.status) && Number.isInteger(value.status) &&
        (value.status === 0 || (value.status >= 100 && value.status <= 599))));
}
