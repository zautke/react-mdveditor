import { memo } from "react"

import { cn } from "@/lib/utils"

export interface EdgeCapsuleProps {
  /** Whether the controlled region is currently shown. */
  pressed: boolean
  onClick: () => void
  /** Accessible name and tooltip; describe the action the click performs. */
  label: string
  className?: string
}

/** Hairline grip ridges, drawn over the surface so the capsule reads as a handle. */
const GRIP_TEXTURE =
  "repeating-linear-gradient(to bottom, transparent 0 3px, color-mix(in oklab, var(--ph-fg-muted) 40%, transparent) 3px 4px)"

/**
 * Thin textured toggle pinned to the left viewport edge, vertically centred.
 * Visible width max(14px, 2vw). An invisible hit area extends it to at least
 * 24px (WCAG 2.2 target size), 40px on phones. Callers reserve
 * max(24px, 2vw) from `sm` up so the hit area never covers content.
 */
const EdgeCapsule = memo(({ pressed, onClick, label, className }: EdgeCapsuleProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={pressed}
    aria-label={label}
    title={label}
    style={{ backgroundImage: GRIP_TEXTURE }}
    className={cn(
      "fixed left-0 top-1/2 -translate-y-1/2 z-(--z-capsule)",
      "w-[max(14px,2vw)] h-[clamp(72px,14vh,140px)] rounded-r-full",
      "bg-ph-surface-3 bg-clip-padding cursor-pointer",
      "before:absolute before:inset-y-0 before:left-0 before:content-['']",
      "before:w-[max(24px,2vw)] max-sm:before:w-10",
      "shadow-[inset_-1px_0_0_var(--ph-border),inset_0_1px_3px_rgb(0_0_0/0.12)]",
      "transition-[width,background-color] duration-(--ph-duration) ease-(--ph-ease)",
      "hover:w-[calc(max(14px,2vw)+2px)] focus-visible:w-[calc(max(14px,2vw)+2px)]",
      "hover:bg-ph-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      "motion-reduce:transition-none",
      className,
    )}
  />
))
EdgeCapsule.displayName = "EdgeCapsule"

export { EdgeCapsule }
