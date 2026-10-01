"use client"

import * as React from "react"
import { forwardRef } from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { motion as Motion } from "motion/react"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import type { AnimateLayoutChanges } from "@dnd-kit/sortable"

import { cn } from "@/lib/utils"
import { TabName } from "./tab-name"
import { TabCloseButton } from "./tab-close-button"
import type {
  TabItem,
  TabOrientation,
  TabVariant,
  CloseButtonPosition,
  CloseButtonShape,
  CloseButtonVisibility,
  TabMotion,
} from "./types"

// ── Animation configuration ─────────────────────────────────────────

// Mirrors the CSS tokens --tab-motion-duration-standard (180ms) / -reduced (90ms)
// and --tab-motion-ease-standard so JS and CSS motion read as one gesture.
const TAB_EASE = [0.2, 0.8, 0.2, 1] as const
const ANIMATION_DISTANCE = 16
const REDUCED_ANIMATION_DISTANCE = 6

const getTabAnimations = (orientation: TabOrientation, motion: TabMotion) => {
  const axis = orientation === "horizontal" ? "x" : "y"
  const duration = motion === "none" ? 0 : motion === "reduced" ? 0.09 : 0.18
  const distance = motion === "reduced" ? REDUCED_ANIMATION_DISTANCE : ANIMATION_DISTANCE
  const scale = motion === "reduced" ? 1 : 0.92

  if (motion === "none") {
    return {
      initial: false,
      animate: {
        opacity: 1,
        scale: 1,
        [axis]: 0,
        transition: { duration: 0 },
      },
      exit: {
        opacity: 0,
        [axis]: 0,
        transition: { duration: 0 },
      },
    }
  }

  return {
    initial: {
      opacity: 0,
      scale,
      [axis]: distance,
    },
    animate: {
      opacity: 1,
      scale: 1,
      [axis]: 0,
      transition: { duration, ease: TAB_EASE },
    },
    exit: {
      opacity: 0,
      scale,
      [axis]: -distance,
      transition: { duration: duration * 0.75, ease: TAB_EASE },
    },
  }
}

// ── DraggableTab ────────────────────────────────────────────────────
// Wraps a Radix tab trigger with dnd-kit sortable drag support and
// framer-motion layout animations. Handles the ARIA role conflict
// between dnd-kit's role="button" and Radix's role="tab".

// Disable layout animation during active sorting to prevent
// framer-motion from fighting with dnd-kit's CSS transforms.
// Only allow layout changes when not in a drag operation.
const disableLayoutDuringDrag: AnimateLayoutChanges = ({
  isSorting,
  wasDragging,
}) => !(isSorting || wasDragging)

export interface DraggableTabProps {
  tab: TabItem
  orientation: TabOrientation
  variant: TabVariant
  showCloseButton: boolean
  closeButtonPosition: CloseButtonPosition
  closeButtonShape: CloseButtonShape
  closeButtonVisibility: CloseButtonVisibility
  onDelete?: (tabId: string) => void
  onRename?: (tabId: string, label: string) => void
  isNew?: boolean
  triggerClassName: string
  tabNameClassName?: string
  closeButtonClassName?: string
  motion: TabMotion
  isDndEnabled: boolean
  /** Whether any tab is currently being dragged (from DndContext) */
  isSortingActive: boolean
}

const DraggableTab = forwardRef<HTMLDivElement, DraggableTabProps>(
  (
    {
      tab,
      orientation,
      variant: _variant,
      showCloseButton,
      closeButtonPosition,
      closeButtonShape,
      closeButtonVisibility,
      onDelete,
      onRename,
      isNew,
      triggerClassName,
      tabNameClassName,
      closeButtonClassName,
      motion,
      isDndEnabled,
      isSortingActive,
    },
    ref
  ) => {
    const animations = getTabAnimations(orientation, motion)

    const {
      attributes,
      listeners,
      setNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({
      id: tab.id,
      disabled: !isDndEnabled || tab.disabled,
      // Prevent framer-motion layout animations from firing during
      // active drag — dnd-kit's CSS transforms handle displacement.
      animateLayoutChanges: disableLayoutDuringDrag,
      transition: {
        duration: motion === "none" ? 0 : motion === "reduced" ? 90 : 180,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      },
    })

    const sortableStyle: React.CSSProperties = {
      // Use Translate (not Transform) since DragOverlay is in use —
      // avoids scale jumps that CSS.Transform can cause.
      transform: CSS.Translate.toString(transform),
      transition,
      opacity: isDragging ? 0.5 : 1,
      zIndex: isDragging ? 50 : undefined,
      containerType: "inline-size" as React.CSSProperties["containerType"],
      // Responsive width clamping via CSS custom properties
      flex: "1 0 auto",
      minWidth: "var(--tab-min-width, 5rem)",
      maxWidth: "var(--tab-max-width, 15rem)",
      position: "relative" as const,
    }

    // Separate dnd-kit role attributes to avoid invalid button>tab nesting.
    // dnd-kit injects role="button" on the wrapper which conflicts with
    // Radix's role="tab" on the inner trigger. We override to role="presentation".
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { role: _dndRole, ...safeAttributes } = attributes

    return (
      <Motion.div
        ref={setNodeRef}
        // Disable framer-motion layout when ANY drag is active — dnd-kit
        // manages displacement transforms; layout fights them and causes jank.
        layout={motion !== "none" && !isSortingActive}
        layoutId={`tab-${tab.id}`}
        initial={isNew ? animations.initial : false}
        animate={animations.animate}
        exit={animations.exit}
        className="relative min-w-0"
        style={sortableStyle}
        role="presentation"
        {...safeAttributes}
        {...listeners}
      >
        <TabsPrimitive.Trigger
          asChild
          ref={ref}
          value={tab.id}
          disabled={tab.disabled}
        >
          <div
            className={cn(
              triggerClassName,
              "group relative w-full",
              "data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
            )}
            style={
              tab.color
                ? ({ "--tab-accent": tab.color } as React.CSSProperties)
                : undefined
            }
            data-tab-color={tab.color ? "" : undefined}
            aria-roledescription={isDndEnabled ? "draggable tab" : undefined}
          >
            <TabName
              icon={tab.icon}
              label={tab.label}
              onRename={onRename ? (label) => onRename(tab.id, label) : undefined}
              className={tabNameClassName}
              iconColor={
                tab.color
                  ? {
                      color: "color-mix(in oklch, var(--tab-accent) 80%, var(--tab-active-text))",
                    }
                  : undefined
              }
            />
            {showCloseButton && tab.closable !== false && onDelete && (
              <TabCloseButton
                tabId={tab.id}
                tabLabel={tab.label}
                onDelete={onDelete}
                position={closeButtonPosition}
                shape={closeButtonShape}
                visibility={closeButtonVisibility}
                disabled={tab.disabled}
                className={closeButtonClassName}
              />
            )}
          </div>
        </TabsPrimitive.Trigger>
      </Motion.div>
    )
  }
)
DraggableTab.displayName = "DraggableTab"

export { DraggableTab }
