"use client"

import { forwardRef } from "react"
import { ChevronLeft, ChevronRight } from "react-feather"
import { cn } from "@/lib/utils"

interface ScrollArrowProps {
  direction: "left" | "right"
  onClick: () => void
  /** No further scroll in this direction: dimmed and removed from the tab order. */
  disabled?: boolean
  className?: string
}

/**
 * ScrollArrow — chevron button that indicates scrollable overflow.
 * Fades in/out based on parent visibility toggle.
 */
const ScrollArrow = forwardRef<HTMLButtonElement, ScrollArrowProps>(
  ({ direction, onClick, disabled = false, className }, ref) => {
    const Icon = direction === "left" ? ChevronLeft : ChevronRight

    return (
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          "inline-flex items-center justify-center h-full w-6 rounded-md",
          "text-[color:var(--tab-text)] transition-[background,color,opacity]",
          "duration-[var(--tab-motion-duration)] ease-[var(--tab-motion-ease)]",
          "hover:bg-[color:var(--tab-hover-bg)] hover:text-[color:var(--tab-active-text)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--tab-focus-ring)]",
          "disabled:opacity-30 disabled:pointer-events-none",
          "flex-shrink-0",
          className
        )}
        aria-label={`Scroll tabs ${direction}`}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
    )
  }
)
ScrollArrow.displayName = "ScrollArrow"

export { ScrollArrow }
export type { ScrollArrowProps }
