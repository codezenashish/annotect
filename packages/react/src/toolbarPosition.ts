export interface ToolbarPosition {
  right: number;
  bottom: number;
}

export type ToolbarCornerPreset = "bottom-right" | "bottom-left" | "top-right" | "top-left";

const baseStorageKey = "pageprobe.toolbar.position";
const baseCornerStorageKey = "pageprobe.toolbar.corner";
const viewportGutter = 8;
const defaultBottomGutter = 16;

export function getToolbarPositionStorageKey(projectKey?: string): string {
  const trimmed = projectKey?.trim();
  return trimmed ? `${baseStorageKey}.${encodeURIComponent(trimmed.slice(0, 128))}` : baseStorageKey;
}

function getToolbarCornerStorageKey(projectKey?: string): string {
  const trimmed = projectKey?.trim();
  return trimmed ? `${baseCornerStorageKey}.${encodeURIComponent(trimmed.slice(0, 128))}` : baseCornerStorageKey;
}

export function readToolbarCorner(projectKey?: string): ToolbarCornerPreset | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const corner = window.localStorage.getItem(getToolbarCornerStorageKey(projectKey));
    return corner === "bottom-right" || corner === "bottom-left" || corner === "top-right" || corner === "top-left"
      ? corner
      : undefined;
  } catch {
    return undefined;
  }
}

export function saveToolbarCorner(corner: ToolbarCornerPreset | undefined, projectKey?: string) {
  if (typeof window === "undefined") return;
  try {
    const key = getToolbarCornerStorageKey(projectKey);
    if (corner) window.localStorage.setItem(key, corner);
    else window.localStorage.removeItem(key);
  } catch {
    // Positioning remains usable for this mount when storage is unavailable.
  }
}

export function clampToolbarPosition(
  position: ToolbarPosition,
  viewportWidth: number,
  viewportHeight: number,
  toolbarWidth: number,
  toolbarHeight: number,
): ToolbarPosition {
  function clamp(offset: number, viewportSize: number, toolbarSize: number) {
    const available = Math.max(0, viewportSize - toolbarSize);
    const gutter = Math.min(viewportGutter, available / 2);
    return Math.min(available - gutter, Math.max(gutter, offset));
  }
  return {
    right: clamp(position.right, viewportWidth, toolbarWidth),
    bottom: clamp(position.bottom, viewportHeight, toolbarHeight),
  };
}

export function resolveToolbarCornerPosition(
  preset: ToolbarCornerPreset,
  viewportWidth: number,
  viewportHeight: number,
  toolbarWidth: number,
  toolbarHeight: number,
): ToolbarPosition {
  const isLeft = preset === "bottom-left" || preset === "top-left";
  const isTop = preset === "top-left" || preset === "top-right";
  const desired: ToolbarPosition = {
    right: isLeft ? Math.max(viewportGutter, viewportWidth - toolbarWidth - viewportGutter) : viewportGutter,
    bottom: isTop ? Math.max(viewportGutter, viewportHeight - toolbarHeight - viewportGutter) : defaultBottomGutter,
  };
  return clampToolbarPosition(desired, viewportWidth, viewportHeight, toolbarWidth, toolbarHeight);
}

export function detectToolbarCorner(
  position: ToolbarPosition | undefined,
  viewportWidth: number,
  viewportHeight: number,
  toolbarWidth: number,
  toolbarHeight: number,
): ToolbarCornerPreset | "custom" {
  if (!position) return "bottom-right";
  const presets: ToolbarCornerPreset[] = ["bottom-right", "bottom-left", "top-right", "top-left"];
  for (const preset of presets) {
    const target = resolveToolbarCornerPosition(preset, viewportWidth, viewportHeight, toolbarWidth, toolbarHeight);
    if (Math.abs(position.right - target.right) <= 12 && Math.abs(position.bottom - target.bottom) <= 12) {
      return preset;
    }
  }
  return "custom";
}

export function readToolbarPosition(projectKey?: string): ToolbarPosition | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const position: Partial<ToolbarPosition> | null = JSON.parse(
      window.localStorage.getItem(getToolbarPositionStorageKey(projectKey)) ?? "null",
    );
    if (typeof position?.right === "number" && Number.isFinite(position.right) && position.right >= 0 &&
        typeof position?.bottom === "number" && Number.isFinite(position.bottom) && position.bottom >= 0) {
      return { right: position.right, bottom: position.bottom };
    }
  } catch {
    // The default position also works with blocked or invalid storage.
  }
}

export function saveToolbarPosition(position: ToolbarPosition, projectKey?: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getToolbarPositionStorageKey(projectKey), JSON.stringify(position));
  } catch {
    // The position still applies during this mount.
  }
}

export function clearToolbarPosition(projectKey?: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(getToolbarPositionStorageKey(projectKey));
    window.localStorage.removeItem(getToolbarCornerStorageKey(projectKey));
    window.localStorage.removeItem(getToolbarCornerStorageKey(projectKey));
  } catch {
    // Ignore denied storage during reset.
  }
}
