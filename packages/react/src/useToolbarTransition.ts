import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { createResizeObserver } from "./runtimeGuards.js";

const shellExpandedProgress = 0.8;
const toolbarSpring = { stiffness: 420, damping: 33, mass: 0.65, restDelta: 0.0004 };

export function useToolbarTransition(expanded: boolean, copyLabel: string, count: string) {
  const reduceMotion = useReducedMotion();
  const tools = useRef<HTMLDivElement>(null);
  const toolsRow = useRef<HTMLDivElement>(null);
  const toolsWidth = useMotionValue("0px");
  const progress = useSpring(0, toolbarSpring);
  // Finish sizing the shell before revealing controls. The same spring reverses the sequence on close.
  const sizeProgress = useTransform(progress, [0, shellExpandedProgress], [0, 1]);
  const controlsVisibility = useTransform(progress, (value) => value > shellExpandedProgress ? "visible" : "hidden");
  const controlsOpacity = useTransform(progress, [shellExpandedProgress, 1], [0, 1]);
  const launcherOpacity = useTransform(progress, [0, 0.35], [1, 0]);
  const closeIconOpacity = useTransform(progress, [0.35, 0.75], [0, 1]);
  const iconRotation = useTransform(progress, [0, 1], ["0deg", "90deg"]);
  const [shellExpanded, setShellExpanded] = useState(false);
  const controlsInteractive = expanded && shellExpanded;

  useMotionValueEvent(controlsVisibility, "change", (visibility) => setShellExpanded(visibility === "visible"));

  useLayoutEffect(() => {
    const row = toolsRow.current;
    if (!row) return;
    const measure = () => toolsWidth.set(`${row.getBoundingClientRect().width}px`);
    measure();
    const observer = createResizeObserver(measure);
    observer?.observe(row);
    return () => observer?.disconnect();
  }, [copyLabel, count, toolsWidth]);

  useLayoutEffect(() => {
    const target = expanded ? 1 : 0;
    if (reduceMotion) progress.jump(target);
    else progress.set(target);
  }, [expanded, progress, reduceMotion]);

  useLayoutEffect(() => {
    const viewport = tools.current;
    if (!viewport) return;
    viewport.toggleAttribute("inert", !controlsInteractive);
    if (!expanded && !shellExpanded) viewport.scrollLeft = 0;
  }, [controlsInteractive, expanded, shellExpanded]);

  return {
    tools,
    toolsRow,
    controlsInteractive,
    style: {
      "--pp-tools-width": toolsWidth,
      "--pp-toolbar-size-progress": sizeProgress,
      "--pp-toolbar-controls-opacity": controlsOpacity,
      "--pp-toolbar-controls-visibility": controlsVisibility,
      "--pp-toolbar-launcher-opacity": launcherOpacity,
      "--pp-toolbar-close-icon-opacity": closeIconOpacity,
      "--pp-toolbar-icon-rotation": iconRotation,
    },
  };
}
