"use client"

import * as React from "react"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion as Motion, useReducedMotion } from "motion/react"
import { ChevronDown, Plus } from "lucide-react"

import { cn } from "@/lib/utils"
import { IconLabel } from "@/components/ui/icon-label"
export type TabOrientation = "horizontal" | "vertical"
export type TabMotion = "standard" | "reduced" | "none"
export interface NewTabMenuItem {
  id: string
  label: string
  icon: React.ReactNode
  onSelect: () => void
  disabled?: boolean
}

// ── NewTabDropdown ──────────────────────────────────────────────────
// Split button: left side creates default new tab, right side opens a
// dropdown menu with document-type choices. Implements WCAG-compliant
// focus management and keyboard navigation for the menu.

export interface NewTabDropdownProps {
  onNewTab: () => void
  menuItems: NewTabMenuItem[]
  newButtonClassName: string
  orientation: TabOrientation
  motion?: TabMotion
  className?: string
  groupClassName?: string
  menuClassName?: string
  menuItemClassName?: string
}

function NewTabDropdown({
  onNewTab,
  menuItems,
  newButtonClassName,
  orientation,
  motion: motionProp = "standard",
  className,
  groupClassName,
  menuClassName,
  menuItemClassName,
}: NewTabDropdownProps) {
  const prefersReduced = useReducedMotion()
  // Downgrade to reduced when the OS asks, as the old TabSystem did.
  const motion = motionProp === "standard" && prefersReduced ? "reduced" : motionProp
  const menuId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [activeMenuIndex, setActiveMenuIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const enabledMenuItems = useMemo(() => menuItems.filter((item) => !item.disabled), [menuItems])

  // Close menu and return focus to trigger
  const closeMenu = useCallback(() => {
    setIsOpen(false)
    setActiveMenuIndex(0)
    triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        closeMenu()
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu()
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [isOpen, closeMenu])

  // Focus first menu item when menu opens
  useEffect(() => {
    if (isOpen && menuRef.current) {
      const firstItem = menuRef.current.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')
      // Delay focus slightly for AnimatePresence
      requestAnimationFrame(() => firstItem?.focus())
    }
  }, [isOpen])

  const handleNewTab = useCallback(() => {
    setIsOpen(false)
    onNewTab()
  }, [onNewTab])

  const handleMenuItemSelect = useCallback((item: NewTabMenuItem) => {
    item.onSelect()
    closeMenu()
  }, [closeMenu])

  // ARIA: Keyboard navigation for the dropdown menu
  const handleMenuKeyDown = useCallback((e: React.KeyboardEvent) => {
    const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')
    if (!items || items.length === 0) return

    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault()
        const nextIdx = (activeMenuIndex + 1) % items.length
        setActiveMenuIndex(nextIdx)
        items[nextIdx]?.focus()
        break
      }
      case "ArrowUp": {
        e.preventDefault()
        const prevIdx = (activeMenuIndex - 1 + items.length) % items.length
        setActiveMenuIndex(prevIdx)
        items[prevIdx]?.focus()
        break
      }
      case "Home": {
        e.preventDefault()
        setActiveMenuIndex(0)
        items[0]?.focus()
        break
      }
      case "End": {
        e.preventDefault()
        const lastIdx = items.length - 1
        setActiveMenuIndex(lastIdx)
        items[lastIdx]?.focus()
        break
      }
      case "Tab": {
        closeMenu()
        break
      }
    }
  }, [activeMenuIndex, closeMenu])

  const menuPositionClass =
    orientation === "horizontal"
      ? "right-0 top-full mt-2"
      : "left-full top-0 ml-2"

  const menuMotion = motion === "none"
    ? {
        initial: false as const,
        animate: { opacity: 1, scale: 1, x: 0, y: 0 },
        exit: { opacity: 0 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, scale: motion === "reduced" ? 0.97 : 0, x: motion === "reduced" ? 0 : 6, y: motion === "reduced" ? 2 : 6 },
        animate: { opacity: 1, scale: 1, x: 0, y: 0 },
        exit: { opacity: 0, scale: motion === "reduced" ? 0.97 : 0.85, x: motion === "reduced" ? 0 : 6, y: motion === "reduced" ? 2 : 6 },
        transition: { duration: motion === "reduced" ? 0.1 : 0.16, ease: [0.2, 0.8, 0.2, 1] as const },
      }

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <div
        className={cn(
          "inline-flex overflow-hidden rounded-md border border-[color:var(--ph-border)] bg-[color:var(--ph-surface)]",
          orientation === "vertical" ? "w-full" : "",
          groupClassName
        )}
      >
        <button
          type="button"
          onClick={handleNewTab}
          className={cn(
            newButtonClassName,
            "app-icon-button-segment-left rounded-none rounded-l-md",
            orientation === "vertical" ? "flex-1" : ""
          )}
          aria-label="Add new tab"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            newButtonClassName,
            "app-icon-button-segment-right rounded-none rounded-r-md border-l border-[color:var(--ph-border)]",
            orientation === "vertical" ? "flex-1" : ""
          )}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-controls={isOpen ? menuId : undefined}
          aria-label="Choose new tab type"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <AnimatePresence>
        {isOpen && menuItems.length > 0 && (
          <Motion.div
            ref={menuRef}
            key="new-tab-menu"
            id={menuId}
            initial={menuMotion.initial}
            animate={menuMotion.animate}
            exit={menuMotion.exit}
            transition={menuMotion.transition}
            className={cn(
              "absolute z-[var(--z-dropdown)] min-w-[220px] origin-top-right rounded-lg border p-1 shadow-[var(--ph-shadow-overlay)]",
              "bg-[color:var(--ph-overlay)] border-[color:var(--ph-border)]",
              menuPositionClass,
              menuClassName
            )}
            role="menu"
            aria-label="New tab type"
            onKeyDown={handleMenuKeyDown}
          >
            {menuItems.map((item, index) => (
              <Motion.button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={item.id === enabledMenuItems[activeMenuIndex]?.id ? 0 : -1}
                onClick={() => handleMenuItemSelect(item)}
                disabled={item.disabled}
                initial={motion === "none" ? false : { opacity: 0, x: motion === "reduced" ? 0 : -8, y: motion === "reduced" ? 2 : 8 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{
                  duration: motion === "none" ? 0 : motion === "reduced" ? 0.08 : 0.12,
                  ease: [0.2, 0.8, 0.2, 1],
                  delay: motion === "standard" ? 0.04 + index * 0.03 : 0,
                }}
                className={cn(
                  "flex w-full items-center rounded-md px-3 py-2 text-sm text-[color:var(--ph-fg-strong)] transition-colors duration-[var(--ph-duration)] ease-[var(--ph-ease)]",
                  "hover:bg-[color:var(--ph-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ph-focus)]",
                  "disabled:pointer-events-none disabled:text-[color:var(--ph-fg-disabled)] disabled:opacity-100",
                  menuItemClassName
                )}
              >
                <IconLabel
                  icon={item.icon}
                  label={item.label}
                  position="left"
                  gutter={8}
                  className="w-full"
                />
              </Motion.button>
            ))}
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
NewTabDropdown.displayName = "NewTabDropdown"

export { NewTabDropdown }
