import { ArrowDown01Icon, ArrowUp01Icon, HierarchyIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { motion, useReducedMotion } from "motion/react";
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { ComponentHierarchyEntry, DomHierarchyNode, ElementHierarchySnapshot } from "@pageprobe/core";

export interface FlattenedHierarchyRow {
  readonly node: Omit<DomHierarchyNode, "children">;
  readonly depth: number;
  readonly role: "ancestor" | "current" | "child";
}

/** Flattens captured ancestors, current target, and bounded child subtree for navigable display. */
export function flattenDomHierarchy(hierarchy: ElementHierarchySnapshot): FlattenedHierarchyRow[] {
  const rows: FlattenedHierarchyRow[] = [];

  hierarchy.ancestors.forEach((ancestor, index) => {
    rows.push({ node: ancestor, depth: index, role: "ancestor" });
  });

  const targetDepth = hierarchy.ancestors.length;
  rows.push({ node: hierarchy.target, depth: targetDepth, role: "current" });

  function appendChildren(children: readonly DomHierarchyNode[], depth: number) {
    for (const child of children) {
      rows.push({ node: child, depth, role: "child" });
      if (child.children.length > 0) {
        appendChildren(child.children, depth + 1);
      }
    }
  }

  appendChildren(hierarchy.target.children, targetDepth + 1);
  return rows;
}

export function formatComponentLabel(entry: ComponentHierarchyEntry): string {
  if (entry.status === "resolved" && entry.name) {
    return entry.framework ? `${entry.name} (${entry.framework})` : entry.name;
  }
  return "Unknown";
}

interface ElementHierarchyViewProps {
  hierarchy: ElementHierarchySnapshot;
  defaultExpanded?: boolean;
  onSelectNode?: (node: Pick<DomHierarchyNode, "refKey" | "locator">, expanded: boolean) => void;
}

export function ElementHierarchyView({
  hierarchy,
  defaultExpanded = false,
  onSelectNode,
}: ElementHierarchyViewProps) {
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const panelId = useId();
  const treeRef = useRef<HTMLUListElement>(null);

  const immediateParent = hierarchy.ancestors[hierarchy.ancestors.length - 1];
  const firstChild = hierarchy.target.children[0];
  const rows = flattenDomHierarchy(hierarchy);
  const { componentHierarchy } = hierarchy;
  const hasKnownComponentChain =
    componentHierarchy.current.status === "resolved" ||
    componentHierarchy.ancestors.some((entry) => entry.status === "resolved");

  function handleTreeKeyDown(event: ReactKeyboardEvent<HTMLUListElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const buttons = Array.from(treeRef.current?.querySelectorAll<HTMLButtonElement>("button.pp-hierarchy-node") ?? []);
    if (buttons.length === 0) return;

    const currentIndex = event.target instanceof HTMLButtonElement ? buttons.indexOf(event.target) : -1;
    if (currentIndex < 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") nextIndex = Math.min(buttons.length - 1, currentIndex + 1);
    else if (event.key === "ArrowUp") nextIndex = Math.max(0, currentIndex - 1);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = buttons.length - 1;
    if (nextIndex === null || nextIndex === currentIndex) return;

    event.preventDefault();
    event.stopPropagation();
    buttons[nextIndex].focus({ preventScroll: true });
  }

  return (
    <div className="pp-hierarchy-view">
      <div className="pp-hierarchy-bar">
        <button
          type="button"
          disabled={!immediateParent || !onSelectNode}
          aria-label={immediateParent ? `Select parent ${immediateParent.label}` : "No parent element"}
          title={immediateParent ? `Select parent ${immediateParent.label}` : "No parent element"}
          onClick={() => immediateParent && onSelectNode?.(immediateParent, expanded)}
        >
          <HugeiconsIcon icon={ArrowUp01Icon} size={12} strokeWidth={1.75} aria-hidden="true" />Parent
        </button>
        <button
          type="button"
          disabled={!firstChild || !onSelectNode}
          aria-label={firstChild ? `Select child ${firstChild.label}` : "No child element"}
          title={firstChild ? `Select child ${firstChild.label}` : "No child element"}
          onClick={() => firstChild && onSelectNode?.(firstChild, expanded)}
        >
          <HugeiconsIcon icon={ArrowDown01Icon} size={12} strokeWidth={1.75} aria-hidden="true" />Child
        </button>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-label="Toggle component and DOM hierarchy"
          onClick={() => setExpanded((open) => !open)}
        >
          <HugeiconsIcon icon={HierarchyIcon} size={12} strokeWidth={1.75} aria-hidden="true" />Tree
        </button>
      </div>
      <motion.div className="pp-hierarchy-disclosure" id={panelId}
        initial={false}
        animate={{ height: expanded ? "auto" : 0, opacity: expanded ? 1 : 0 }}
        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 35, mass: 0.7 }}
        aria-hidden={!expanded}
        inert={!expanded}
      >
        <div className="pp-hierarchy-panel" aria-label="Component and DOM hierarchy">
          <span
            className="pp-hierarchy-component-pill"
            data-status={componentHierarchy.current.status}
            title={`Framework component: ${formatComponentLabel(componentHierarchy.current)}`}
          >
            Component: <strong>{formatComponentLabel(componentHierarchy.current)}</strong>
          </span>
          <section className="pp-hierarchy-section" aria-label="Framework component hierarchy">
            <h4 className="pp-hierarchy-heading">Framework components</h4>
            {!hasKnownComponentChain ? (
              <p className="pp-hierarchy-note">Unknown (no reliable adapter metadata available).</p>
            ) : (
              <div className="pp-hierarchy-components">
                {componentHierarchy.truncatedAncestors && (
                  <span className="pp-hierarchy-note">…</span>
                )}
                {componentHierarchy.ancestors.map((ancestor, index) => (
                  <span
                    key={`comp-anc-${index}`}
                    className="pp-hierarchy-component-chip"
                    data-status={ancestor.status}
                  >
                    {formatComponentLabel(ancestor)}
                  </span>
                ))}
                <span
                  className="pp-hierarchy-component-chip"
                  data-status={componentHierarchy.current.status}
                >
                  {formatComponentLabel(componentHierarchy.current)}
                </span>
              </div>
            )}
          </section>
          <section className="pp-hierarchy-section" aria-label="DOM structure">
            <h4 className="pp-hierarchy-heading">DOM structure</h4>
            {hierarchy.ancestorsTruncated && (
              <p className="pp-hierarchy-note">Earlier ancestors omitted (depth limit reached).</p>
            )}
            <ul
              ref={treeRef}
              className="pp-hierarchy-tree"
              aria-label="DOM ancestors and children"
              onKeyDown={handleTreeKeyDown}
            >
              {rows.map((row) => {
                const isCurrent = row.role === "current";
                return (
                  <li key={`${row.role}-${row.node.refKey}`}>
                    <button
                      type="button"
                      className="pp-hierarchy-node"
                      style={{ "--pp-tree-depth": row.depth } as CSSProperties}
                      aria-current={isCurrent ? "true" : undefined}
                      disabled={!onSelectNode}
                      onClick={() => onSelectNode?.(row.node, expanded)}
                    >
                      <span className="pp-hierarchy-node-label" title={row.node.label}>
                        {row.node.label}
                      </span>
                      {row.node.isShadowHost && (
                        <span className="pp-hierarchy-node-badge">shadow</span>
                      )}
                      {row.node.component.status === "resolved" && row.node.component.name && (
                        <span className="pp-hierarchy-node-badge">{row.node.component.name}</span>
                      )}
                      {row.node.truncatedChildren && row.node.childCount > 0 && (
                        <span className="pp-hierarchy-node-badge">+{row.node.childCount}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {hierarchy.truncatedTree && (
              <p className="pp-hierarchy-note">
                Showing {hierarchy.totalCapturedNodes} bounded DOM nodes.
              </p>
            )}
          </section>
        </div>
      </motion.div>
    </div>
  );
}
