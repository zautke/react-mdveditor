"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { TabName } from "./tab-name"
import type { TabItem } from "./types"

// ── TabDragOverlay ──────────────────────────────────────────────────
// Ghost element rendered inside DragOverlay during tab reorder drag.
// Mimics the visual appearance of the dragged tab.

export interface TabDragOverlayProps {
  tab: TabItem
  triggerClassName: string
  tabNameClassName?: string
  className?: string
}

function TabDragOverlay({ tab, triggerClassName, tabNameClassName, className }: TabDragOverlayProps) {
  return (
    <div
      className={cn("pointer-events-none scale-[1.03] opacity-95", className)}
      style={{ containerType: "inline-size" as React.CSSProperties["containerType"] }}
      aria-hidden="true"
    >
      {/* Shadow lives on the trigger so it follows the variant's own silhouette (pill, trapezoid, …) */}
      <div
        className={cn(triggerClassName, "w-full shadow-[var(--tab-drag-shadow)]")}
        style={
          tab.color
            ? ({ "--tab-accent": tab.color } as React.CSSProperties)
            : undefined
        }
        data-tab-color={tab.color ? "" : undefined}
        data-state="active"
      >
        <TabName
          icon={tab.icon}
          label={tab.label}
          className={tabNameClassName}
          iconColor={
            tab.color
              ? { color: "color-mix(in oklch, var(--tab-accent) 80%, var(--tab-active-text))" }
              : undefined
          }
        />
      </div>
    </div>
  )
}
TabDragOverlay.displayName = "TabDragOverlay"

export { TabDragOverlay }
