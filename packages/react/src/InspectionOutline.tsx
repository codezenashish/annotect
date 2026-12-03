import { motion, useReducedMotion, type Transition } from "motion/react";

const hoverSpring = {
  type: "spring", stiffness: 500, damping: 40, mass: 0.5, restDelta: 0.1,
} satisfies Transition;

interface InspectionOutlineProps {
  bounds: DOMRectReadOnly;
  clip: { top: number; right: number; bottom: number; left: number };
  selected?: boolean;
  saved?: boolean;
  radius?: string;
  hover?: { move: boolean; corners: string[] };
}

export function InspectionOutline({ bounds, clip, selected, saved, radius, hover }: InspectionOutlineProps) {
  const reduceMotion = useReducedMotion();
  const clipWidth = Math.max(0, clip.right - clip.left);
  const clipHeight = Math.max(0, clip.bottom - clip.top);
  const visibleWidth = Math.min(bounds.right, clip.right) - Math.max(bounds.left, clip.left);
  const visibleHeight = Math.min(bounds.bottom, clip.bottom) - Math.max(bounds.top, clip.top);
  const isClipped = visibleWidth <= 0 || visibleHeight <= 0;
  const opacity = { duration: reduceMotion ? 0 : 0.12 };
  const geometry = hover && {
    x: bounds.left,
    y: bounds.top,
    width: bounds.width,
    height: bounds.height,
    borderTopLeftRadius: hover.corners[0],
    borderTopRightRadius: hover.corners[1],
    borderBottomRightRadius: hover.corners[2],
    borderBottomLeftRadius: hover.corners[3],
  };

  return (
    <div
      className="pp-outline-clip"
      data-clipped={isClipped || undefined}
      aria-hidden="true"
      style={hover ? {
        // Keep Motion coordinates in viewport space even when the clipping ancestor changes.
        inset: 0,
        clipPath: `polygon(${clip.left}px ${clip.top}px, ${clip.right}px ${clip.top}px, ${clip.right}px ${clip.bottom}px, ${clip.left}px ${clip.bottom}px)`,
      } : {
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
        initial={reduceMotion ? false : { ...geometry, opacity: hover ? 0 : 0.88 }}
        animate={{ ...geometry, opacity: 1 }}
        exit={hover ? { opacity: 0, transition: opacity } : undefined}
        transition={{ default: hover?.move && !reduceMotion ? hoverSpring : { duration: 0 }, opacity }}
        style={hover ? { left: 0, top: 0 } : {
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
