import { Add01Icon, ArrowDown01Icon, Camera01Icon, CodeIcon, EyeIcon, EyeOffIcon, Layers01Icon, ScanIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type {
  AnnotationTargetStatus,
  DomHierarchyNode,
  ElementHierarchySnapshot,
  readElementDetails,
} from "@pageprobe/core";
import { ElementHierarchyView } from "./ElementHierarchyView.js";
import {
  computePopoverHorizontalLayout,
  computePopoverTop,
  resolvePopoverGap,
  validateFeedbackInput,
} from "./annotationPosition.js";
import {
  annotationPriorities,
  type AnnotationPriority,
  type ReservedScreenshotAttachment,
} from "./annotationTypes.js";
import { useGeometryScheduler } from "./geometrySchedulerContext.js";
import type { ContextDetailLevel } from "./pageProbeAppearance.js";
import { createResizeObserver } from "./runtimeGuards.js";

const popoverSpring = { type: "spring", stiffness: 420, damping: 35, mass: 0.7 } as const;

type ElementDetails = ReturnType<typeof readElementDetails>;

interface AnnotationPopoverProps {
  anchor?: DOMRectReadOnly;
  label: string;
  element?: ElementDetails;
  number?: number;
  members?: readonly string[];
  dimensions?: { width: number; height: number };
  hierarchy?: ElementHierarchySnapshot;
  defaultHierarchyExpanded?: boolean;
  contextDetail?: ContextDetailLevel;
  resolutionStatus?: AnnotationTargetStatus;
  resolvedTargetCount?: number;
  totalTargetCount?: number;
  initialComment: string;
  initialGroupName?: string;
  initialPriority?: AnnotationPriority;
  isHidden?: boolean;
  /** Reserved for V21 screenshot context capture; no capture is performed in V05. */
  screenshot?: ReservedScreenshotAttachment;
  copyStatus?: "idle" | "copying" | "copied";
  onCopy?: () => void;
  onToggleHidden?: () => void;
  onSelectHierarchyNode?: (
    node: Pick<DomHierarchyNode, "refKey" | "locator">,
    currentComment: string,
    hierarchyExpanded: boolean,
  ) => void;
  onSave: (comment: string, groupName?: string, priority?: AnnotationPriority) => void;
  onCancel: () => void;
  onRemove?: () => void;
}

function ElementToken({ element, full = false }: { element: ElementDetails; full?: boolean }) {
  const className = element.cssClassName?.trim();
  return <code className="pp-element-token">
    {full && "<"}<span className="pp-syntax-tag">{element.htmlTagName}</span>
    {element.id && <>{full ? " id=" : "#"}<span className="pp-syntax-value">{full ? `"${element.id}"` : element.id}</span></>}
    {className && (full
      ? <>{" "}<span className="pp-syntax-property">class</span>=<span className="pp-syntax-value">"{className}"</span></>
      : <span className="pp-syntax-value">.{className.split(/\s+/).join(".")}</span>)}
    {full && ">"}
  </code>;
}

function ElementProperties({ element, contextDetail = "standard" }: {
  element: ElementDetails;
  contextDetail?: ContextDetailLevel;
}) {
  const styles = element.computedStyles;
  const properties = contextDetail === "compact"
    ? []
    : Object.entries(styles).filter(([name, value]) => {
        if (!value) return false;
        if (name === "flexDirection" || name === "justifyContent" || name === "alignItems") {
          return /flex|grid/.test(styles.display ?? "");
        }
        return name !== "gap" || value !== "normal";
      });
  return (
    <div className="pp-element-details">
      <ElementToken element={element} full />
      {properties.length > 0 && (
        <dl className="pp-element-properties" aria-label="Computed styles">
          {properties.map(([name, value]) => (
            <div key={name}>
              <dt className="pp-syntax-property">{name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:</dt>
              <dd className="pp-syntax-value">{value};</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function resizeTextarea(field: HTMLTextAreaElement) {
  const borders = field.offsetHeight - field.clientHeight;
  const scrollTop = field.scrollTop;
  field.style.height = "0px";
  field.style.height = `${field.scrollHeight + borders}px`;
  field.scrollTop = scrollTop;
}

export function AnnotationPopover({
  anchor, label, element, number, members, dimensions, hierarchy, defaultHierarchyExpanded = false,
  contextDetail = "standard", resolutionStatus = "resolved", resolvedTargetCount, totalTargetCount,
  initialComment, initialGroupName, initialPriority,
  isHidden = false, screenshot, copyStatus = "idle", onCopy, onToggleHidden, onSelectHierarchyNode,
  onSave, onCancel, onRemove,
}: AnnotationPopoverProps) {
  const isPresent = useIsPresent();
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion ? { duration: 0 } : popoverSpring;
  const hasDetails = Boolean(element || members?.length);
  const elementName = hierarchy?.componentHierarchy.current.name;
  const title = elementName || (element
    ? element.htmlTagName.charAt(0).toUpperCase() + element.htmlTagName.slice(1)
    : label);
  const [comment, setComment] = useState(initialComment);
  const [groupName, setGroupName] = useState(initialGroupName ?? "");
  const [priority, setPriority] = useState<AnnotationPriority | undefined>(initialPriority);
  const [detailsExpanded, setDetailsExpanded] = useState(
    contextDetail === "detailed" ? true : contextDetail === "compact" ? false : Boolean(members),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const titleId = useId();
  const detailsId = useId();
  const errorId = useId();
  const commentId = useId();
  const screenshotHintId = useId();
  const panel = useRef<HTMLFormElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const anchorRef = useRef(anchor);
  const placeRef = useRef<() => void>(undefined);
  const scheduler = useGeometryScheduler();

  function submitFeedback() {
    const result = validateFeedbackInput(comment, groupName, priority);
    if (!result.valid) {
      setValidationError(result.error);
      textarea.current?.focus({ preventScroll: true });
      return;
    }
    setValidationError(null);
    onSave(result.comment, result.groupName, result.priority);
  }

  useLayoutEffect(() => {
    if (textarea.current) resizeTextarea(textarea.current);
  }, [comment]);

  useLayoutEffect(() => {
    if (!isPresent) return;
    const form = panel.current;
    const root = form?.getRootNode();
    const activeElement = () =>
      (typeof ShadowRoot === "function" && root instanceof ShadowRoot ? root.activeElement : null) ??
      document.activeElement;
    const previousFocus = activeElement();
    textarea.current?.focus({ preventScroll: true });
    return () => {
      if (form?.contains(activeElement()) &&
          previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [isPresent]);

  useLayoutEffect(() => {
    const form = panel.current;
    if (!form) return;

    const viewport = window.visualViewport;
    const toolbar = document.querySelector(".pp-inspect-toolbar[data-pageprobe-ui]");
    const gap = resolvePopoverGap(getComputedStyle(form).getPropertyValue("--pp-space-2"));
    let lastFieldWidth = 0;
    const place = () => {
      const currentAnchor = anchorRef.current;
      const { clientWidth, clientHeight } = document.documentElement;
      const viewportWidth = Math.min(clientWidth, viewport?.width ?? clientWidth);
      const viewportHeight = Math.min(clientHeight, viewport?.height ?? clientHeight);
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportTop = viewport?.offsetTop ?? 0;
      form.style.setProperty("--pp-editor-width", `${Math.max(0, viewportWidth - gap * 2)}px`);
      const toolbarBounds = toolbar?.getBoundingClientRect();
      const { left, availableHeight, maxHeight } = computePopoverHorizontalLayout({
        anchor: currentAnchor,
        popoverWidth: form.offsetWidth,
        viewport: { left: viewportLeft, top: viewportTop, width: viewportWidth, height: viewportHeight },
        toolbarBounds,
        gap,
      });
      form.style.setProperty("--pp-editor-height", `${maxHeight}px`);
      const field = textarea.current;
      if (field && field.clientWidth !== lastFieldWidth) {
        lastFieldWidth = field.clientWidth;
        resizeTextarea(field);
      }
      const top = computePopoverTop({
        anchor: currentAnchor,
        popoverHeight: form.offsetHeight,
        viewportTop,
        availableHeight,
        gap,
      });
      form.style.left = `${left}px`;
      form.style.top = `${top}px`;
    };

    placeRef.current = place;
    place();
    const subscription = scheduler.subscribe(place);
    const observer = createResizeObserver(() => scheduler.schedule());
    observer?.observe(form);
    if (toolbar) observer?.observe(toolbar);
    return () => {
      placeRef.current = undefined;
      subscription.dispose();
      observer?.disconnect();
    };
  }, [scheduler]);

  useLayoutEffect(() => {
    anchorRef.current = anchor;
    placeRef.current?.();
  }, [anchor]);

  return (
    <motion.form
      ref={panel}
      data-exiting={!isPresent || undefined}
      inert={!isPresent}
      initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduceMotion ? 0 : 4, transition: { duration: reduceMotion ? 0 : 0.16 } }}
      transition={transition}
      className="pp-annotation-popover pp-panel"
      role="dialog"
      aria-labelledby={titleId}
      aria-hidden={!isPresent}
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        submitFeedback();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          event.nativeEvent.stopPropagation();
          onCancel();
          return;
        }
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.nativeEvent.stopPropagation();
          submitFeedback();
        }
      }}
      onKeyUp={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="pp-annotation-heading">
        <span className="pp-annotation-element-icon" aria-hidden="true">
          <HugeiconsIcon icon={members ? Layers01Icon : ScanIcon} size={17} strokeWidth={1.75} />
        </span>
        <div className="pp-annotation-heading-copy">
          <div className="pp-annotation-title">
            {number !== undefined && <span className="pp-annotation-number">#{number}</span>}
            <span className="pp-annotation-label" id={titleId} title={label}>{title}</span>
          </div>
          {dimensions && (
            <span className="pp-annotation-dimensions">
              {Math.round(dimensions.width)} × {Math.round(dimensions.height)} px
            </span>
          )}
        </div>
        {onToggleHidden && (
          <button
            type="button"
            className="pp-annotation-visibility"
            aria-label={isHidden ? "Show annotation outline" : "Hide annotation outline"}
            aria-pressed={isHidden}
            title={isHidden ? "Show annotation outline" : "Hide annotation outline"}
            onClick={onToggleHidden}
          >
            <HugeiconsIcon icon={isHidden ? EyeOffIcon : EyeIcon} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        {hasDetails && (
          <button
            type="button"
            className="pp-annotation-disclosure"
            aria-label={members ? "Selected element details" : "Element details"}
            aria-expanded={detailsExpanded}
            aria-controls={detailsId}
            onClick={() => setDetailsExpanded((open) => !open)}
          >
            <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
      </div>
      {resolutionStatus !== "resolved" && (
        <div className="pp-annotation-resolution" role="status" data-status={resolutionStatus}>
          <span className="pp-annotation-resolution-badge">
            {resolutionStatus === "unresolved"
              ? "Unresolved target"
              : `Partial target (${resolvedTargetCount ?? 0}/${totalTargetCount ?? 0})`}
          </span>
          <span className="pp-annotation-resolution-note">
            {resolutionStatus === "unresolved"
              ? "Original element is detached or changed."
              : "Some selected elements are detached or changed."}
          </span>
        </div>
      )}
      {(hasDetails || hierarchy) && (
        <div className="pp-annotation-context" data-selection={members ? "group" : undefined}>
          {element && (
            <div className="pp-annotation-selector" title={label}>
              <HugeiconsIcon icon={CodeIcon} size={13} strokeWidth={1.65} aria-hidden="true" />
              <ElementToken element={element} />
            </div>
          )}
          {hierarchy && (
            <ElementHierarchyView
              hierarchy={hierarchy}
              defaultExpanded={defaultHierarchyExpanded}
              onSelectNode={onSelectHierarchyNode
                ? (node, treeExpanded) => onSelectHierarchyNode(node, comment, treeExpanded)
                : undefined}
            />
          )}
          <motion.div
            className="pp-annotation-details"
            id={detailsId}
            initial={false}
            animate={{ height: detailsExpanded ? "auto" : 0, opacity: detailsExpanded ? 1 : 0 }}
            transition={transition}
            aria-hidden={!detailsExpanded}
            inert={!detailsExpanded}
          >
            <div className="pp-annotation-details-content" tabIndex={detailsExpanded ? 0 : -1}
              aria-label="Selection details">
              {element && <ElementProperties element={element} contextDetail={contextDetail} />}
              {members && (
                <ul className="pp-annotation-members" aria-label="Selected elements">
                  {members.map((member, index) => <li key={index} title={member}>{member}</li>)}
                </ul>
              )}
            </div>
          </motion.div>
        </div>
      )}
      <label className="pp-annotation-feedback-label" htmlFor={commentId}>Feedback</label>
      <div className="pp-annotation-feedback">
        <textarea
          ref={textarea}
          id={commentId}
          aria-invalid={validationError ? true : undefined}
          aria-describedby={validationError ? errorId : undefined}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          placeholder="Describe what should change…"
          rows={2}
          value={comment}
          onChange={(event) => {
            const next = event.target.value;
            setComment(next);
            if (validationError && next.trim()) setValidationError(null);
          }}
        />
        <div className="pp-annotation-feedback-footer" data-reserved="v21" data-screenshot-status={screenshot?.status ?? "unavailable"}>
          <button
            type="button"
            className="pp-screenshot-reserved"
            disabled
            aria-label="Screenshot attachment (not available yet)"
            aria-describedby={screenshotHintId}
            title="Screenshot attachment is not available yet"
          >
            <HugeiconsIcon icon={Camera01Icon} strokeWidth={1.75} aria-hidden="true" />
            <span>Attach screenshot</span>
          </button>
          <span id={screenshotHintId} className="pp-screenshot-status">
            Not available yet
          </span>
          <output className="pp-annotation-count-text" aria-label="Character count" aria-live="off">{comment.length}</output>
        </div>
      </div>
      {validationError && (
        <p id={errorId} className="pp-annotation-error" role="alert">
          {validationError}
        </p>
      )}
      {members && (
        <input
          className="pp-annotation-group-name"
          aria-label="Group name (optional)"
          placeholder="Group name (optional)"
          maxLength={80}
          value={groupName}
          onChange={(event) => setGroupName(event.target.value)}
        />
      )}
      <div className="pp-annotation-priority" role="group" aria-label="Priority (optional)">
        <span className="pp-annotation-field-label" aria-hidden="true">Priority</span>
        <div className="pp-priority-pills">
          {annotationPriorities.map((level) => {
            const active = priority === level;
            return (
              <button
                key={level}
                type="button"
                className="pp-priority-pill"
                data-priority={level}
                aria-pressed={active}
                onClick={() => setPriority((current) => (current === level ? undefined : level))}
              >
                {level[0].toUpperCase() + level.slice(1)}
              </button>
            );
          })}
        </div>
      </div>
      <div className="pp-annotation-actions">
        {onRemove && <button type="button" className="pp-annotation-remove" onClick={onRemove}>Remove</button>}
        {onCopy && (
          <button
            type="button"
            className="pp-annotation-copy"
            disabled={copyStatus === "copying"}
            aria-label="Copy annotation feedback"
            onClick={onCopy}
          >
            {copyStatus === "copying" ? "Copying…" : copyStatus === "copied" ? "Copied" : "Copy"}
          </button>
        )}
        <button type="button" className="pp-annotation-cancel" onClick={onCancel}>
          <kbd aria-hidden="true">Esc</kbd>Cancel
        </button>
        <button
          type="submit"
          className="pp-annotation-submit"
          disabled={!comment.trim()}
          aria-keyshortcuts="Control+Enter Meta+Enter"
        >
          {onRemove ? "Save" : (
            <><HugeiconsIcon icon={Add01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />Add annotation</>
          )}
        </button>
      </div>
    </motion.form>
  );
}
