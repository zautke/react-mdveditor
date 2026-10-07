"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Braces, Code2, Download, FilePlus2, FileText, LayoutTemplate, Settings, Workflow } from "lucide-react"
import { Tabs, type SwitcherGroup, type TabsOrientation } from "@abmex/ui/tabs"
import { SortableRail, SortableSheetList, SortableTab } from "@abmex/ui/tabs/sortable"
import { ButtonGroup } from "@abmex/ui/button-group"
import { ThemeToggle } from "@abmex/ui/theme-toggle"
import { NewTabDropdown, type NewTabMenuItem } from "@braisenly/ui/new-tab-dropdown"

type HarnessKind = "markdown" | "mermaid" | "html" | "react"

interface HarnessTab {
  id: string
  label: string
  kind: HarnessKind
  description: string
  closable?: boolean
  disabled?: boolean
}

const KIND_META = {
  markdown: { label: "Markdown", code: "MD", icon: FileText, color: "oklch(0.7 0.14 230)", suffix: ".md" },
  mermaid: { label: "Mermaid", code: "MMD", icon: Workflow, color: "oklch(0.72 0.15 145)", suffix: ".mmd" },
  html: { label: "HTML", code: "HTML", icon: Code2, color: "oklch(0.68 0.17 45)", suffix: ".html" },
  react: { label: "React", code: "TSX", icon: Braces, color: "oklch(0.7 0.13 285)", suffix: ".tsx" },
} satisfies Record<HarnessKind, {
  label: string
  code: string
  icon: typeof FileText
  color: string
  suffix: string
}>

const INITIAL_TABS: HarnessTab[] = [
  { id: "readme", label: "README.md", kind: "markdown", description: "Controlled selection and panel composition.", closable: false },
  { id: "notes", label: "Notes.md", kind: "markdown", description: "Double-click this label to exercise inline rename." },
  { id: "diagram", label: "Architecture.mmd", kind: "mermaid", description: "Pointer, touch, and keyboard drag all reorder the same data." },
  { id: "preview", label: "Preview.html", kind: "html", description: "The split add control can create typed tabs." },
  { id: "component", label: "InteractiveComponentWithALongName.tsx", kind: "react", description: "Long labels clamp and overflow without widening the page." },
  { id: "disabled", label: "Disabled.md", kind: "markdown", description: "Disabled tabs remain visible but cannot activate or drag.", disabled: true },
]

export function TabbarHarness() {
  const [items, setItems] = useState(INITIAL_TABS)
  const [activeTab, setActiveTab] = useState(INITIAL_TABS[0].id)
  const [nextId, setNextId] = useState(1)

  const addTab = useCallback((kind: HarnessKind) => {
    const meta = KIND_META[kind]
    const id = `${kind}-${nextId}`
    setItems((current) => [
      ...current,
      { id, label: `${meta.label} ${nextId}${meta.suffix}`, kind, description: `New ${meta.label} tab created inside the isolated harness.` },
    ])
    setActiveTab(id)
    setNextId((value) => value + 1)
  }, [nextId])

  const menuItems = useMemo<NewTabMenuItem[]>(
    () => (Object.keys(KIND_META) as HarnessKind[]).map((kind) => {
      const Icon = KIND_META[kind].icon
      return { id: kind, label: `New ${KIND_META[kind].label}`, icon: <Icon className="h-4 w-4" />, onSelect: () => addTab(kind) }
    }),
    [addTab],
  )

  const deleteTab = useCallback((tabId: string) => {
    setItems((current) => {
      if (current.length <= 1) return current
      const removedIndex = current.findIndex((item) => item.id === tabId)
      const next = current.filter((item) => item.id !== tabId)
      if (activeTab === tabId) setActiveTab(next[Math.min(Math.max(removedIndex, 0), next.length - 1)].id)
      return next
    })
  }, [activeTab])

  const renameTab = useCallback((tabId: string, label: string) => {
    const nextLabel = label.trim()
    if (!nextLabel) return
    setItems((current) => current.map((item) => (item.id === tabId ? { ...item, label: nextLabel } : item)))
  }, [])

  const reorderTabs = useCallback((tabIds: string[]) => {
    setItems((current) => {
      const byId = new Map(current.map((item) => [item.id, item]))
      return tabIds.map((id) => byId.get(id)).filter((item): item is HarnessTab => Boolean(item))
    })
  }, [])

  // Toolbar state mirrors docdex: orientation, switcher, theme (local only in the harness).
  const [orientation, setOrientation] = useState<TabsOrientation>("horizontal")
  const [theme, setTheme] = useState<"light" | "dark">("light")
  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light")
    document.documentElement.classList.toggle("dark", theme === "dark")
  }, [theme])
  const switcherGroups = useMemo<SwitcherGroup[]>(
    () => [{ label: "Open", items: items.map((item) => ({ value: item.id, label: item.label, meta: KIND_META[item.kind].label })) }],
    [items],
  )

  const ids = useMemo(() => items.map((item) => item.id), [items])
  const labelOf = useCallback((id: string) => items.find((item) => item.id === id)?.label ?? id, [items])

  const tabNodes = items.map((item) => {
    const meta = KIND_META[item.kind]
    const Icon = meta.icon
    return (
      <SortableTab key={item.id} value={item.id} color={meta.color} disabled={item.disabled}>
        <Icon className="h-3.5 w-3.5 shrink-0" data-slot="icon" aria-hidden="true" />
        <Tabs.Tab.Label onRename={(name) => renameTab(item.id, name)}>{item.label}</Tabs.Tab.Label>
        <Tabs.Tab.Chip>{meta.code}</Tabs.Tab.Chip>
        {items.length > 1 && item.closable !== false && !item.disabled && (
          <Tabs.Tab.Close onClose={() => deleteTab(item.id)} />
        )}
      </SortableTab>
    )
  })

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-start px-3 py-12 sm:px-6">
      <section className="w-full min-w-0" aria-label="Tabbar development harness">
        <h1 className="sr-only">Tabbar isolation harness</h1>
        {/* Same toolbar order as docdex: [orientation | switcher] [new] [upload][download] [theme] [settings] */}
        <div role="toolbar" aria-label="Document actions" className="mb-2 flex items-center justify-end gap-1">
          <ButtonGroup aria-label="Tab layout" className="mr-1">
            <Tabs.OrientationToggle
              value={orientation}
              onValueChange={setOrientation}
              itemLabels={{ horizontal: "Horizontal tabs", vertical: "Vertical tabs" }}
            />
            <Tabs.Switcher groups={switcherGroups} value={activeTab} onSelect={setActiveTab} triggerClassName="size-9" />
          </ButtonGroup>
          <div className="mr-1">
            <NewTabDropdown
              onNewTab={() => addTab("markdown")}
              menuItems={menuItems}
              newButtonClassName="inline-flex h-7 w-7 items-center justify-center"
              orientation="horizontal"
            />
          </div>
          <button type="button" aria-label="Upload file to new tab" className="inline-flex size-9 items-center justify-center">
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Download document as file" className="inline-flex size-9 items-center justify-center">
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>
          <ThemeToggle theme={theme} onToggle={() => setTheme((t) => (t === "dark" ? "light" : "dark"))} />
          <button type="button" aria-label="Open settings" className="inline-flex size-9 items-center justify-center">
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          orientation={orientation}
          density="compact"
          className={`flex w-full min-w-0 ${orientation === "horizontal" ? "flex-col" : "flex-row"}`}
        >
          {orientation === "horizontal" ? (
            <SortableSheetList items={ids} onReorder={reorderTabs} getLabel={labelOf} aria-label="Document tabs">
              {tabNodes}
            </SortableSheetList>
          ) : (
            <SortableRail items={ids} onReorder={reorderTabs} getLabel={labelOf} aria-label="Document tabs">
              {tabNodes}
            </SortableRail>
          )}
          {items.map((item) => (
            <Tabs.Panel key={item.id} value={item.id} keepMounted={false}>
              <div data-testid="tab-content-shell" className="min-h-64 border border-ph-border bg-ph-surface-2 p-6">
                <div className="flex items-center gap-3">
                  <LayoutTemplate className="h-5 w-5 text-ph-primary" aria-hidden="true" />
                  <p className="m-0 font-medium">{item.label}</p>
                </div>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-ph-fg-sage">{item.description}</p>
              </div>
            </Tabs.Panel>
          ))}
        </Tabs>
      </section>
    </main>
  )
}
