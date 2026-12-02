import { useEffect, useState } from "react";
import type { AnimationPauseScope, FeedbackContextDetail, FeedbackExportDetail, FeedbackExportFormat } from "@annotect/core";
import { readMediaQuery } from "./runtimeGuards.js";

export const accentOptions = [
  { name: "Azure", color: "--pp-marker-blue" },
  { name: "Mint", color: "--pp-marker-green" },
  { name: "Violet", color: "--pp-marker-purple" },
  { name: "Coral", color: "--pp-marker-red" },
] as const;

export type ProbeAccent = typeof accentOptions[number]["name"];
export type ProbeTheme = "system" | "light" | "dark";
export type ContextDetailLevel = FeedbackContextDetail;
export type InspectShortcut = "Alt+Shift+I" | "Alt+Shift+P" | "Alt+Shift+V" | "off";

export interface ProbePreferences {
  theme: ProbeTheme;
  accent: ProbeAccent;
  showOutline: boolean;
  showTooltip: boolean;
  contextDetail?: ContextDetailLevel;
  animationScope?: AnimationPauseScope;
  pauseVideos?: boolean;
  exportFormat?: FeedbackExportFormat;
  exportDetail?: FeedbackExportDetail;
  exportTemplate?: string;
  inspectShortcut?: InspectShortcut;
}

export function useProbeAppearance(preferences: ProbePreferences) {
  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    const scheme = readMediaQuery("(prefers-color-scheme: dark)");
    if (!scheme) return;
    const update = () => setSystemDark(scheme.matches);
    update();
    scheme.addEventListener?.("change", update);
    return () => scheme.removeEventListener?.("change", update);
  }, []);

  const theme = preferences.theme === "system"
    ? systemDark ? "dark" : "light"
    : preferences.theme;
  return {
    "data-theme": theme,
    "data-accent": preferences.accent.toLowerCase(),
  };
}

export type ProbeAppearance = ReturnType<typeof useProbeAppearance>;
