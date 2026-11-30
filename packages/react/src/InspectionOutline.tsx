import { motion, useReducedMotion } from "motion/react";

interface InspectionOutlineProps {
  bounds: DOMRectReadOnly;
  clip: { top: number; right: number; bottom: number; left: number };
  selected?: boolean;
  saved?: boolean;
  radius?: string;
}

export function InspectionOutline({ bounds, clip, selected, saved, radius }: InspectionOutlineProps) {
  const reduceMotion = useReducedMotion();
  const clipWidth = Math.max(0, clip.right - clip.left);
  const clipHeight = Math.max(0, clip.bottom - clip.top);
  const visibleWidth = Math.min(bounds.right, clip.right) - Math.max(bounds.left, clip.left);
  const visibleHeight = Math.min(bounds.bottom, clip.bottom) - Math.max(bounds.top, clip.top);
  const isClipped = visibleWidth <= 0 || visibleHeight <= 0;

  return (
    <div
      className="pp-outline-clip"
      data-clipped={isClipped || undefined}
      aria-hidden="true"
      style={{
        top: clip.top,
        left: clip.left,
        width: clipWidth,
        height: clipHeight,
      }}
    >
      <motion.div
        className="pp-inspection-outline"
        data-selected={selected || undefined}
        data-state={selected ? "selected" : saved ? "saved" : "hover"}
        initial={reduceMotion ? false : { opacity: 0.88 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.12 }}
        style={{
          left: bounds.left - clip.left,
          top: bounds.top - clip.top,
          width: bounds.width,
          height: bounds.height,
          borderRadius: radius === "0px" ? undefined : radius,
        }}
      >
        <span className="pp-outline-corner" data-corner="tl" />
        <span className="pp-outline-corner" data-corner="tr" />
        <span className="pp-outline-corner" data-corner="bl" />
        <span className="pp-outline-corner" data-corner="br" />
      </motion.div>
    </div>
  );
}
