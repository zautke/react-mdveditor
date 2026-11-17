import { useState, useEffect, useId, DragEvent, memo, useRef, useCallback, createElement, useMemo, Suspense } from 'react'
import { FilePlus2, Download, Settings, PanelLeft } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { EdgeCapsule } from '@/components/ui/edge-capsule'
import { Tabs, matchesShortcut, useOverflowEdges, type SwitcherGroup, type SwitcherItem } from '@abmex/ui/tabs'
import { ButtonGroup } from '@abmex/ui/button-group'
import { ThemeToggle } from '@abmex/ui/theme-toggle'
import { SortableSheetList, SortableRail, SortableTab } from '@abmex/ui/tabs/sortable'
import { NewTabDropdown, type NewTabMenuItem } from '@braisenly/ui/new-tab-dropdown'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { loadState, saveState, subscribeToState, peekState, markDeleted, flushOnUnload } from '@/lib/storage'
import { adoptMerged } from '@/lib/adopt-merged'
import { documentTypeRegistry, DOCUMENT_GROUPS, FALLBACK_KIND } from '@/lib/document-types'
import { validateFile } from '@/lib/file-validation'
import { UrlInputModal } from '@/components/markdown/UrlInputModal'
import { SettingsDialog } from '@/components/ui/settings-dialog'
import { PersistenceStatus } from '@/components/ui/persistence-status'
import { useUserSettings } from '@/lib/user-settings'
import { useMediaQuery } from '@/lib/use-media-query'
import { useResolvedTheme, useThemeTransitioning } from '@/lib/theme'
import type { FetchUrlResult } from '@/lib/url-fetch'

// ── ARIA: status announcement for preview updates ───────────────────
const PREVIEW_DEBOUNCE_MS = 1500
const SWITCHER_SHORTCUT = 'Ctrl+K'

// File picker: every registered extension plus plain-text formats that open as fallback-kind documents.
const FILE_PICKER_ACCEPT = [
  'text/*',
  ...documentTypeRegistry.allExtensions(),
  ...['.yaml', '.yml', '.toml', '.xml', '.csv', '.tsv', '.log', '.cfg', '.ini', '.conf', '.sh', '.bash', '.zsh', '.fish', '.py', '.rb', '.rs', '.go', '.java', '.kt', '.swift', '.c', '.cpp', '.h', '.hpp', '.css', '.scss', '.sass', '.less', '.sql', '.graphql', '.gql', '.env', '.gitignore', '.editorconfig', '.prettierrc', '.eslintrc'],
].join(',')

// ── Document model ──────────────────────────────────────────────────
// `kind` links each document to a registered plugin via the registry.

interface EditorDocument {
  id: string
  title: string
  content: string
  kind: string
  persistedToFileSystem: boolean
  filePath?: string
}

// ── Initial content ─────────────────────────────────────────────────
// Used only on first launch (no localStorage).  Delegates to the
// markdown plugin's default content if the registry is loaded;
// otherwise uses a hard-wired fallback (shouldn't happen in practice).

const initialContent = `# React Markdown Demo

This is a **comprehensive** markdown renderer with *full* features:

## Features
- [x] GitHub Flavored Markdown
- [x] Syntax highlighting
- [x] Tables & Task lists
- [x] Math equations (MathJax)
- [x] **Mermaid diagrams**

---

## Mermaid Diagrams

### Flowchart

\`\`\`mermaid
flowchart TD
    A[Start] --> B{Is it working?}
    B -->|Yes| C[Great!]
    B -->|No| D[Debug]
    D --> B
    C --> E[End]
\`\`\`

### Sequence Diagram

\`\`\`mermaid
sequenceDiagram
    participant Alice
    participant Bob
    Alice->>Bob: Hello Bob!
    Bob-->>Alice: Hi Alice!
    Alice->>Bob: How are you?
    Bob-->>Alice: Great, thanks!
\`\`\`

---

## Math Rendering

Inline: $E = mc^2$ | Block:

$$
\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)
$$

## Code Highlighting

\`\`\`typescript
interface User {
  id: number
  name: string
}

const getUser = (id: number): User | undefined =>
  users.find(user => user.id === id)
\`\`\`

## Table Example

| Feature | Supported | Notes |
|---------|-----------|-------|
| Markdown | ✅ | Full CommonMark |
| Mermaid | ✅ | 7 diagram types! |
| Math | ✅ | MathJax support |

> **Tip:** Drop a file onto this editor to load it!`

// ── Memoized sub-components ─────────────────────────────────────────

const InputPane = memo(({
  content,
  onContentChange,
  onPaste,
  isExpanded,
  editorId,
  label,
}: {
  content: string
  onContentChange: (value: string) => void
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void
  isExpanded: boolean
  editorId: string
  label: string
}) => {
  const headingId = `${editorId}-heading`
  const helpId = `${editorId}-help`

  return (
    <section
      aria-label="Document source editor"
      className={cn(
        "transition-all duration-400 ease-out",
        "will-change-[flex,opacity] transform-gpu backface-hidden",
        isExpanded
          ? "flex-[0] w-0 min-w-0 p-0 border-0 opacity-0 overflow-hidden"
          : "flex-1 p-4 border-r border-border opacity-100"
      )}
    >
      <div className="flex items-center mb-4">
        <h3 id={headingId} className="m-0 text-lg font-semibold text-foreground">Editor</h3>
      </div>
      <textarea
        id={editorId}
        value={content}
        onChange={(e) => onContentChange(e.target.value)}
        onPaste={onPaste}
        aria-labelledby={headingId}
        aria-describedby={helpId}
        aria-multiline="true"
        spellCheck
        className={cn(
          "w-full h-[calc(100%-3rem)] p-2",
          "border border-input rounded-md",
          "font-mono text-sm leading-relaxed caret-primary",
          "bg-background text-foreground",
          "resize-none",
          "focus:outline-none focus:ring-2 focus:ring-ring"
        )}
        placeholder="Start typing..."
      />
      <div id={helpId} className="sr-only">
        Write {label} here. The preview updates automatically in the adjacent panel.
      </div>
    </section>
  )
}, (prevProps, nextProps) => {
  return prevProps.content === nextProps.content &&
         prevProps.isExpanded === nextProps.isExpanded &&
         prevProps.label === nextProps.label
})
InputPane.displayName = 'InputPane'

// Dynamic RenderPane — resolves renderer from the registry.
// Suspense boundary enables lazy-loaded plugin renderers (e.g. mermaid, react).
const RenderPane = memo(({
  content,
  kind,
  documentId,
  onContentChange,
  onTitleChange,
}: {
  content: string
  kind: string
  documentId: string
  onContentChange?: (next: string) => void
  onTitleChange?: (title: string) => void
}) => {
  const plugin = documentTypeRegistry.get(kind)
  return (
    <Suspense fallback={
      <div className="p-4 text-muted-foreground animate-pulse" role="status">
        <span className="sr-only">Loading renderer</span>
        Loading renderer…
      </div>
    }>
      <div
        className={cn(
          "transform-gpu",
          plugin.layout === 'canvas' ? "h-full overflow-hidden p-0" : "p-4",
        )}
        role="document"
        aria-label="Rendered preview content"
      >
        {createElement(plugin.renderer, {
          content,
          documentId,
          onContentChange,
          onTitleChange,
          mode: plugin.layout === 'canvas' ? 'editor' : 'preview',
        })}
      </div>
    </Suspense>
  )
}, (prevProps, nextProps) => {
  // Callbacks are not compared: they close over doc.id and stable setters only.
  return prevProps.content === nextProps.content &&
         prevProps.kind === nextProps.kind &&
         prevProps.documentId === nextProps.documentId
})
RenderPane.displayName = 'RenderPane'

// ── External file injection (CLI: `mde file.md`) ─────────────────────

interface MdeFilePayload { id?: string; title: string; content: string; filePath: string }

interface SavePickerFileHandle {
  readonly name: string
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>
    close: () => Promise<void>
  }>
}

interface SavePickerOptions {
  suggestedName: string
  startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos'
  types: Array<{
    description: string
    accept: Record<string, string[]>
  }>
}

type SavePickerWindow = Window & typeof globalThis & {
  showSaveFilePicker?: (options: SavePickerOptions) => Promise<SavePickerFileHandle>
}

// ── Helpers ─────────────────────────────────────────────────────────

let docCounter = 1
const generateDocId = () => `doc-${Date.now()}-${docCounter++}`

const getDownloadFileName = (title: string | undefined, extension: string) => {
  const baseName = (title?.trim() || 'document')
  return baseName.toLowerCase().endsWith(extension.toLowerCase())
    ? baseName
    : `${baseName}${extension}`
}

const saveBlobWithAnchor = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/** Apply the kind's `normalize` hook to ingested text (identity when the plugin has none). */
const normalizeFor = (kind: string, text: string): string =>
  documentTypeRegistry.get(kind).normalize?.(text) ?? text

// ── Main component ──────────────────────────────────────────────────

/**
 * The document a first-run user starts with, when storage has nothing to restore.
 *
 * Built per call with a generated id. It used to be a module constant with the
 * hard-coded id `doc-1` — the same id the very first document of every older
 * install already has. An offline boot would create the placeholder, buffer it,
 * and the reconnect merge (which is keyed by document id, local wins) would
 * overwrite the user's real `doc-1` with the boilerplate.
 */
function createFirstRunDocument(): EditorDocument {
  return {
    id: generateDocId(),
    title: 'Untitled-1',
    content: initialContent,
    kind: FALLBACK_KIND,
    persistedToFileSystem: false,
  }
}

function DocumentWorkspace() {
  // Multi-document state — hydrated from the SQLite sidecar after mount. It starts
  // EMPTY rather than with a default document: hydration is async, so seeding a
  // default here would render a tab for a document that is about to be replaced,
  // leaving a phantom tab behind. The first-run document is created only once
  // hydration confirms there is nothing to restore.
  const [documents, setDocuments] = useState<EditorDocument[]>([])
  const [activeDocId, setActiveDocId] = useState('')
  const [isExpanded, setIsExpanded] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [urlModalOpen, setUrlModalOpen] = useState(false)
  const [urlModalPrefill, setUrlModalPrefill] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Gates the persistence effects so the initial defaults aren't written back
  // before the sidecar has hydrated real state (which would clobber the DB).
  const hydratedRef = useRef(false)
  // The latest rendered list, and each document exactly as last handed to storage (or
  // adopted from it). A document object that differs from its entry here holds an edit
  // storage has not seen; adopting a merge must not overwrite it.
  const documentsRef = useRef<EditorDocument[]>([])
  const lastSavedRef = useRef(new Map<string, EditorDocument>())
  useEffect(() => { documentsRef.current = documents }, [documents])

  // Id of an untouched first-run placeholder, if we had to invent one because
  // hydration found nothing. While the list is exactly that one pristine document
  // we skip persisting entirely — `saveState` buffers to localStorage even when it
  // declines to PUT, and a buffered placeholder is indistinguishable from a real
  // offline edit once the reconnect merge runs. Cleared the moment it is touched.
  const placeholderIdRef = useRef<string | null>(null)

  // ── User settings ───────────────────────────────────────────────
  const { settings, updateSettings } = useUserSettings()
  const resolvedTheme = useResolvedTheme()
  const themeTransitioning = useThemeTransitioning()
  // Breakpoints match Tailwind sm (640) and lg (1024).
  const isPhone = useMediaQuery('(max-width: 639.98px)')
  const isSplit = useMediaQuery('(min-width: 1024px)')
  // Phones always use the rail (as a drawer) without overwriting the saved setting.
  const tabOrientation = isPhone ? 'vertical' : settings.tabOrientation
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawerRef = useRef<HTMLDivElement>(null)
  const toolbarOverflow = useOverflowEdges('x')
  const [railFilter, setRailFilter] = useState('')
  const [switcherOpen, setSwitcherOpen] = useState(false)

  // App-owned shortcut: the kit Switcher binds no global keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matchesShortcut(e, SWITCHER_SHORTCUT)) return
      e.preventDefault()
      setSwitcherOpen(open => !open)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ── Persistence ─────────────────────────────────────────────────
  // Each effect is gated on `hydratedRef` — see the hydration effect below.

  const isUntouchedPlaceholder = (docs: EditorDocument[]): boolean =>
    placeholderIdRef.current !== null &&
    docs.length === 1 &&
    docs[0].id === placeholderIdRef.current &&
    docs[0].content === initialContent

  useEffect(() => {
    if (!hydratedRef.current) return
    if (isUntouchedPlaceholder(documents)) return
    placeholderIdRef.current = null
    const timer = setTimeout(() => {
      // The ref, not this closure's list: a merge adopted since (the ref is set at once,
      // React commits a task later) must not be answered with the pre-merge list.
      const latest = documentsRef.current
      lastSavedRef.current = new Map(latest.map(d => [d.id, d]))
      void saveState('documents', latest)
    }, 500)
    return () => clearTimeout(timer)
  }, [documents])

  useEffect(() => {
    if (!hydratedRef.current) return
    void saveState('activeDocId', activeDocId)
  }, [activeDocId])

  useEffect(() => {
    if (!hydratedRef.current) return
    void saveState('isExpanded', isExpanded)
  }, [isExpanded])

  // ── Derived values ──────────────────────────────────────────────

  const activeDoc = documents.find(d => d.id === activeDocId) || documents[0]
  const activeContent = activeDoc?.content || ''
  const activeKind = activeDoc?.kind || FALLBACK_KIND
  const activePlugin = documentTypeRegistry.get(activeKind)
  const activeUsesCanvasLayout = useMemo(
    () => activePlugin.layout === 'canvas' && (activePlugin.canUseCanvas?.(activeContent) ?? true),
    [activeContent, activePlugin],
  )

  // handleNewTab — placed before tabs/menu so useMemo closures can capture it safely.
  // Uses functional updater to read docs.length inside setState, removing the
  // dependency on `documents.length` and making this callback fully stable.
  const handleNewTab = useCallback((kind: string = FALLBACK_KIND) => {
    const plugin = documentTypeRegistry.get(kind)
    const newId = generateDocId()
    setDocuments(docs => {
      const newDoc: EditorDocument = {
        id: newId,
        title: plugin.defaultTitle(docs.length + 1),
        content: plugin.defaultContent,
        kind: plugin.kind,
        persistedToFileSystem: false,
      }
      return [...docs, newDoc]
    })
    setActiveDocId(newId)
  }, [])

  // createDocFromText — create a new document from raw text (Open-in-MDE panel).
  // Kind is auto-detected from content; mirrors handleNewTab's id/title flow.
  const createDocFromText = useCallback((text: string) => {
    const kind = documentTypeRegistry.detect(text) ?? FALLBACK_KIND
    const plugin = documentTypeRegistry.get(kind)
    const newId = generateDocId()
    setDocuments(docs => {
      const newDoc: EditorDocument = {
        id: newId,
        title: plugin.defaultTitle(docs.length + 1),
        content: normalizeFor(kind, text),
        kind: plugin.kind,
        persistedToFileSystem: false,
      }
      return [...docs, newDoc]
    })
    setActiveDocId(newId)
  }, [])

  // Bridge: expose createDocFromText as window.mdeCreateDoc so a `.tsx` document
  // rendered in a tab (e.g. examples/open-in-mde-button.tsx) can create new docs.
  useEffect(() => {
    ;(window as unknown as { mdeCreateDoc?: (t: string) => void }).mdeCreateDoc = createDocFromText
    return () => {
      delete (window as unknown as { mdeCreateDoc?: (t: string) => void }).mdeCreateDoc
    }
  }, [createDocFromText])

  // openExternalFiles — stable callback for CLI file injection via /api/mde-open or HMR
  const openExternalFiles = useCallback((files: MdeFilePayload[]) => {
    if (files.length === 0) return
    let lastId = ''
    setDocuments(docs => {
      let next = [...docs]
      const seenFilePaths = new Set(
        next.map(doc => doc.filePath).filter((filePath): filePath is string => Boolean(filePath))
      )
      const seenIds = new Set(next.map(doc => doc.id))
      for (const file of files) {
        // The server derives `id` from the path, so a second delivery of the same open
        // (websocket event plus the pending queue, or another tab) is skipped here.
        if (seenFilePaths.has(file.filePath) || (file.id && seenIds.has(file.id))) continue
        const baseName = file.filePath.split(/[\\/]/).pop() ?? file.filePath
        const kind = documentTypeRegistry.getByFileName(baseName)?.plugin.kind
          ?? documentTypeRegistry.detect(file.content)
        const newId = file.id ?? generateDocId()
        seenIds.add(newId)
        lastId = newId
        next = [
          ...next,
          {
            id: newId,
            title: documentTypeRegistry.stripExtension(baseName),
            content: normalizeFor(kind, file.content),
            kind,
            persistedToFileSystem: true,
            filePath: file.filePath,
          },
        ]
        seenFilePaths.add(file.filePath)
      }
      return next
    })
    if (lastId) setActiveDocId(lastId)
  }, [])

  // Mount: hydrate persisted state from the sidecar, THEN apply CLI-queued files
  // on top — so hydration never clobbers freshly-opened documents. Setting
  // `hydratedRef` last is what unlocks the persistence effects above.
  useEffect(() => {
    let cancelled = false
    // Files the CLI delivers over the websocket while hydration is still running. Opening
    // them at once would be undone by the `setDocuments(loaded)` below, and the server
    // does not queue what it delivered, so they are held here until hydration is done.
    const early: MdeFilePayload[] = []
    void (async () => {
      const [savedDocs, savedActive, savedExpanded] = await Promise.all([
        loadState<EditorDocument[]>('documents', []),
        loadState<string>('activeDocId', ''),
        loadState<boolean>('isExpanded', false),
      ])
      if (cancelled) return
      if (savedDocs.length > 0) {
        // Migration: backfill `kind` for documents saved before the registry existed.
        const loaded = savedDocs.map(doc => ({
          ...doc,
          kind: doc.kind ?? documentTypeRegistry.detect(doc.content),
          persistedToFileSystem: doc.persistedToFileSystem ?? Boolean(doc.filePath),
        }))
        lastSavedRef.current = new Map(loaded.map(d => [d.id, d]))
        setDocuments(loaded)
        // A missing or stale active id would leave no tab selected and no panel rendered.
        setActiveDocId(savedDocs.some(doc => doc.id === savedActive) ? savedActive : (savedDocs[0]?.id ?? ''))
      } else {
        // Nothing to restore (first run, or storage is offline with an empty buffer):
        // only now do we create the starter document. It is NOT persisted until the
        // user actually edits it — see placeholderIdRef.
        const placeholder = createFirstRunDocument()
        placeholderIdRef.current = placeholder.id
        setDocuments([placeholder])
        setActiveDocId(placeholder.id)
      }
      setIsExpanded(savedExpanded)

      // Saves are now allowed. This does NOT mean "write to the database": when the
      // sidecar is unreachable, `saveState` buffers to localStorage and refuses to
      // PUT, because writing our (possibly default) view back would destroy the real
      // documents. That invariant lives in storage.ts; here we only ensure the
      // initial render isn't itself treated as a user edit.
      hydratedRef.current = true
      if (early.length > 0) openExternalFiles(early.splice(0))

      // CLI: apply files queued by `mde file.md`, appended after hydration.
      try {
        const r = await fetch('/api/mde-pending')
        const { files } = (await r.json()) as { files: MdeFilePayload[] }
        if (!cancelled && files.length > 0) openExternalFiles(files)
      } catch {
        // Not in dev mode or no server — ignore.
      }
    })()

    if (import.meta.hot) {
      import.meta.hot.on('mde:open-files', (data: { files: MdeFilePayload[] }) => {
        if (hydratedRef.current) openExternalFiles(data.files)
        else early.push(...data.files)
      })
    }

    return () => { cancelled = true }
  }, [openExternalFiles])

  // Adopt any wholesale replacement of the persisted state: a reconnect merge, or a
  // reconcile forced by a 409 when another tab wrote first.
  //
  // This is keyed on the storage revision, NOT on the status edge into `online`.
  // A 409-driven reconcile happens while the status is already `online`, and
  // `setStatus` is a no-op when unchanged — so the old status subscription never
  // fired for exactly the case that matters, React kept its superseded list, and
  // the next debounced save pushed that list back over the merged server state.
  useEffect(() => {
    return subscribeToState(() => {
      const merged = peekState<EditorDocument[]>('documents', [])
      if (merged.length === 0) return
      // Per document, keeping what storage has not seen (see adoptMerged).
      const adopted = adoptMerged(
        merged.map(doc => ({
          ...doc,
          kind: doc.kind ?? documentTypeRegistry.detect(doc.content),
          persistedToFileSystem: doc.persistedToFileSystem ?? Boolean(doc.filePath),
        })),
        documentsRef.current,
        lastSavedRef.current,
        placeholderIdRef.current,
      )
      lastSavedRef.current = adopted.saved
      documentsRef.current = adopted.next
      setDocuments(adopted.next)
    })
  }, [])

  // The documents save is debounced 500ms; without this, closing the tab right after
  // typing loses those edits. sendBeacon survives unload where fetch does not.
  useEffect(() => {
    const flushNow = () => {
      // Before hydration `documents` is the empty initial list; flushing it would
      // overwrite a real offline buffer.
      if (!hydratedRef.current) return
      if (isUntouchedPlaceholder(documents)) return
      // The ref, not the closure's list: see the debounced save.
      const latest = documentsRef.current
      lastSavedRef.current = new Map(latest.map(d => [d.id, d]))
      flushOnUnload('documents', latest)
      flushOnUnload('activeDocId', activeDocId)
    }
    // `pagehide`/`beforeunload` fire unconditionally: the visibility guard belongs
    // only on visibilitychange. A pagehide that arrives while the document is still
    // `visible` used to skip the flush and drop up to 500ms of typing.
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return
      flushNow()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flushNow)
    window.addEventListener('beforeunload', flushNow)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flushNow)
      window.removeEventListener('beforeunload', flushNow)
    }
  }, [documents, activeDocId])

  // Tabs — include plugin icon for each document.
  // Memoized with a metadata fingerprint so content edits (which update `documents`)
  // don't recreate tab items — only id/title/kind/count changes matter for tabs.
  const docMetaKey = documents.map(d => `${d.id}\0${d.title}\0${d.kind}`).join('\n')

  const tabs = useMemo(() =>
    documents.map(doc => {
      const plugin = documentTypeRegistry.get(doc.kind)
      return {
        id: doc.id,
        label: doc.title,
        kind: doc.kind,
        kindLabel: plugin.label,
        chipCode: plugin.chipCode,
        group: plugin.group,
        icon: createElement(plugin.icon, { className: 'h-3.5 w-3.5 shrink-0', 'data-slot': 'icon', 'aria-hidden': true } as Record<string, unknown>),
        closable: documents.length > 1,
        color: plugin.tabColor,
      }
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docMetaKey]
  )

  const tabIds = useMemo(() => tabs.map(t => t.id), [tabs])
  // Drag announcements name tabs by title, not by document id.
  const tabLabel = useCallback((id: string) => tabs.find(t => t.id === id)?.label ?? id, [tabs])

  // Switcher groups: each plugin declares its `group`; DOCUMENT_GROUPS fixes the order.
  const switcherGroups: SwitcherGroup[] = useMemo(() => {
    const buckets = new Map<string, SwitcherItem[]>()
    for (const t of tabs) {
      if (!buckets.has(t.group)) buckets.set(t.group, [])
      buckets.get(t.group)!.push({ value: t.id, label: t.label, meta: t.kindLabel, color: t.color })
    }
    return DOCUMENT_GROUPS
      .filter(g => buckets.has(g))
      .map(label => ({ label, items: buckets.get(label)! }))
  }, [tabs])

  const railTabs = useMemo(() => {
    const q = railFilter.trim().toLowerCase()
    return q ? tabs.filter(t => t.label.toLowerCase().includes(q) || t.kindLabel.toLowerCase().includes(q)) : tabs
  }, [tabs, railFilter])

  // New-tab dropdown menu — one item per registered document type.
  // Memoized because the registry is static and handleNewTab is fully stable ([] deps).
  const newTabMenuItems: NewTabMenuItem[] = useMemo(() =>
    documentTypeRegistry.all().map(plugin => ({
      id: `new-${plugin.kind}`,
      label: `New ${plugin.label}`,
      icon: createElement(plugin.icon, { className: 'h-4 w-4' }),
      onSelect: () => handleNewTab(plugin.kind),
    })),
    [handleNewTab]
  )

  // ── Event handlers ──────────────────────────────────────────────

  const toggleExpanded = useCallback(() => {
    setIsExpanded(prev => !prev)
  }, [])

  const handleDragEnter = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.currentTarget === e.target) {
      setIsDragging(false)
    }
  }, [])

  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedText = e.clipboardData.getData('text/plain')
    const textarea = e.currentTarget
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const before = activeContent.substring(0, start)
    const after = activeContent.substring(end)
    const rawText = before + pastedText + after

    // Empty doc: detect the kind on the raw text (HTML/mermaid/...), then normalize it.
    // Non-empty doc: keep the kind and normalize only the pasted fragment.
    const isEmpty = !activeContent.trim()
    const detectedKind = isEmpty ? documentTypeRegistry.detect(rawText) : activeKind
    const resultingText = isEmpty
      ? normalizeFor(detectedKind, rawText)
      : before + normalizeFor(detectedKind, pastedText) + after

    if (resultingText !== rawText || detectedKind !== activeKind) {
      // Either the text was normalized OR document kind changed — handle manually
      e.preventDefault()
      setDocuments(docs => docs.map(d =>
        d.id === activeDocId ? { ...d, content: resultingText, kind: detectedKind } : d
      ))
      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = resultingText.length - after.length
        textarea.focus()
      }, 0)
    }
    // Otherwise: nothing normalized and same kind — let browser handle paste normally
  }, [activeContent, activeDocId, activeKind])

  // ── URL modal success handler ────────────────────────────────────
  const handleUrlModalSuccess = useCallback((result: FetchUrlResult) => {
    const newId = generateDocId()
    const title = result.meta.title ?? result.meta.siteName ?? 'Web Article'
    // The claiming plugin names the kind; the thunk is deliberately not run.
    const kind = documentTypeRegistry.findIngestor(result.meta.sourceUrl)?.plugin.kind
      ?? documentTypeRegistry.detect(result.content)
    setDocuments(docs => [
      ...docs,
      { id: newId, title, content: result.content, kind, persistedToFileSystem: false },
    ])
    setActiveDocId(newId)
  }, [])

  const handleDrop = useCallback(async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    // Plain text drop — check for URL first, then open as new tab
    const text = e.dataTransfer.getData('text/plain')
    if (text) {
      // A plugin claims the text (e.g. a URL) → auto-fetch or open modal depending on user setting
      const ingestor = documentTypeRegistry.findIngestor(text)
      if (ingestor) {
        const openModal = () => {
          setUrlModalPrefill(text.trim())
          setUrlModalOpen(true)
        }
        if (settings.urlDragAutoFetch) {
          // Auto-fetch: skip modal, create document directly.
          // On failure, fall back to the confirmation modal.
          ingestor.run()
            .then(({ content, title }) => {
              const newId = generateDocId()
              setDocuments(docs => [
                ...docs,
                { id: newId, title, content, kind: ingestor.plugin.kind, persistedToFileSystem: false },
              ])
              setActiveDocId(newId)
            })
            .catch(openModal)
        } else {
          openModal()
        }
        return
      }
      const detectedKind = documentTypeRegistry.detect(text)
      const newId = generateDocId()
      setDocuments(docs => {
          const newDoc: EditorDocument = {
            id: newId,
            title: documentTypeRegistry.get(detectedKind).defaultTitle(docs.length + 1),
            content: normalizeFor(detectedKind, text),
            kind: detectedKind,
            persistedToFileSystem: false,
          }
        return [...docs, newDoc]
      })
      setActiveDocId(newId)
      return
    }

    // File drop — validate with blacklist + binary check, then open in new tab
    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      const file = files[0]
      const result = await validateFile(file)
      if (!result.safe) {
        console.warn(`[FileDrop] Rejected "${file.name}": ${result.reason}`)
        return
      }
      const reader = new FileReader()
      reader.onload = (event) => {
        const content = event.target?.result
        // An empty file still opens (as an empty tab).
        if (typeof content === 'string') {
          const kind = documentTypeRegistry.getByFileName(file.name)?.plugin.kind ?? documentTypeRegistry.detect(content)
          const newId = generateDocId()
          const newDoc: EditorDocument = {
            id: newId,
            title: documentTypeRegistry.stripExtension(file.name),
            content: normalizeFor(kind, content),
            kind,
            persistedToFileSystem: true,
            // Browsers only expose the filename for dropped files (no OS path).
            filePath: file.name,
          }
          setDocuments(docs => [...docs, newDoc])
          setActiveDocId(newId)
        }
      }
      reader.readAsText(file)
    }
  }, [settings.urlDragAutoFetch])

  const handleDocumentContentChange = useCallback((documentId: string, value: string) => {
    setDocuments(docs => docs.map(d =>
      d.id === documentId ? { ...d, content: value } : d
    ))
  }, [])

  const handleContentChange = useCallback((value: string) => {
    handleDocumentContentChange(activeDocId, value)
  }, [activeDocId, handleDocumentContentChange])

  const handleRenameTab = useCallback((tabId: string, title: string) => {
    const nextTitle = title.trim()
    if (!nextTitle) return
    setDocuments(docs => docs.map(d =>
      d.id === tabId ? { ...d, title: nextTitle } : d
    ))
  }, [])

  const handleTabChange = useCallback((tabId: string) => {
    setActiveDocId(tabId)
    setDrawerOpen(false)
  }, [])

  // The drawer is modal: everything outside its portal is inert while it is open.
  useEffect(() => {
    const root = document.getElementById('root')
    if (!root || !drawerOpen) return
    root.inert = true
    return () => { root.inert = false }
  }, [drawerOpen])

  // Leaving the phone layout closes the drawer so the inline rail takes over.
  useEffect(() => { if (!isPhone) setDrawerOpen(false) }, [isPhone])

  const handleDeleteTab = useCallback((tabId: string) => {
    if (documents.length <= 1) return
    const idx = documents.findIndex(d => d.id === tabId)
    const newDocs = documents.filter(d => d.id !== tabId)
    // Tombstone the id so a reconnect merge cannot resurrect a document the user
    // deleted while storage was offline.
    markDeleted(tabId)
    setDocuments(newDocs)
    if (activeDocId === tabId) {
      const newActiveIdx = Math.min(idx, newDocs.length - 1)
      setActiveDocId(newDocs[newActiveIdx].id)
    }
  }, [documents, activeDocId])

  const handleReorderTabs = useCallback((newOrder: string[]) => {
    setDocuments(docs => {
      const docMap = new Map(docs.map(d => [d.id, d]))
      return newOrder.map(id => docMap.get(id)!).filter(Boolean)
    })
  }, [])

  const handleAddFile = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const handleFileInputChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate with blacklist + binary check before reading
    const result = await validateFile(file)
    if (!result.safe) {
      console.warn(`[FileInput] Rejected "${file.name}": ${result.reason}`)
      e.target.value = ''
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      const content = event.target?.result
      // An empty file still opens (as an empty tab).
      if (typeof content === 'string') {
        const kind = documentTypeRegistry.getByFileName(file.name)?.plugin.kind ?? documentTypeRegistry.detect(content)
        const newId = generateDocId()
        const newDoc: EditorDocument = {
          id: newId,
          title: documentTypeRegistry.stripExtension(file.name),
          content: normalizeFor(kind, content),
          kind,
          persistedToFileSystem: true,
          // Browsers only expose the filename for uploaded files (no OS path).
          filePath: file.name,
        }
        setDocuments(docs => [...docs, newDoc])
        setActiveDocId(newId)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }, [])

  const handleSave = useCallback(async () => {
    const plugin = documentTypeRegistry.get(activeKind)
    const blob = new Blob([activeContent], { type: plugin.exportMimeType })
    const filename = getDownloadFileName(activeDoc?.title, plugin.exportExtension)
    const savePickerWindow = window as SavePickerWindow

    if (savePickerWindow.showSaveFilePicker) {
      let handle: SavePickerFileHandle | null = null
      try {
        handle = await savePickerWindow.showSaveFilePicker({
          // Uses the current tab title as the Save dialog's default file name.
          suggestedName: filename,
          startIn: 'downloads',
          types: [
            {
              description: `${plugin.label} file`,
              accept: {
                [plugin.exportMimeType]: [plugin.exportExtension],
              },
            },
          ],
        })
      } catch (error) {
        // Only a dismissed dialog is the user's "no". Anything else falls back below.
        if (error instanceof DOMException && error.name === 'AbortError') {
          // The browser gives the same error for a cancelled dialog and for a file it
          // refused after "Save"; the message is the only way to tell them apart later.
          console.info('[FileSave] No file chosen:', error.message)
          return
        }
        console.warn('[FileSave] Save picker failed, falling back to browser download.', error)
      }
      if (handle) {
        try {
          const writable = await handle.createWritable()
          await writable.write(blob)
          await writable.close()
          const savedName = handle.name
          setDocuments(docs => docs.map(d =>
            d.id === activeDocId
              ? {
                  ...d,
                  title: savedName,
                  persistedToFileSystem: true,
                  filePath: d.filePath ?? savedName,
                }
              : d
          ))
          return
        } catch (error) {
          // The user chose a file, so a failed write must not pass silently (the browser
          // reports a blocked write as AbortError too): say so and download instead.
          console.warn('[FileSave] Writing the chosen file failed, falling back to browser download.', error)
        }
      }
    }
    saveBlobWithAnchor(blob, filename)
    setDocuments(docs => docs.map(d =>
      d.id === activeDocId
        ? {
            ...d,
            title: filename,
            persistedToFileSystem: true,
            filePath: d.filePath ?? filename,
          }
        : d
    ))
  }, [activeContent, activeKind, activeDoc?.title, activeDocId])

  // ── ARIA: unique IDs and live-region state ───────────────────────
  const editorId = useId()
  const previewStatusId = `${editorId}-preview-status`
  const [previewStatus, setPreviewStatus] = useState('')
  const previewDebounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Announce preview updates after a pause in typing
  useEffect(() => {
    clearTimeout(previewDebounceRef.current)
    previewDebounceRef.current = setTimeout(() => {
      setPreviewStatus('Preview updated')
      // Clear after brief announcement window
      setTimeout(() => setPreviewStatus(''), 500)
    }, PREVIEW_DEBOUNCE_MS)
    return () => clearTimeout(previewDebounceRef.current)
  }, [activeContent])

  // ── Render ──────────────────────────────────────────────────────

  const newTabControl = (
    <NewTabDropdown
      onNewTab={() => handleNewTab(FALLBACK_KIND)}
      menuItems={newTabMenuItems}
      newButtonClassName="app-icon-button app-icon-button-segment"
      orientation="horizontal"
    />
  )

              const renderTab = (t: typeof tabs[number], rail: boolean) => (
                <SortableTab key={t.id} value={t.id} color={t.color}>
                  {/* Sheet tabs lead with the kind chip (folder-tab mockup); the rail keeps the icon */}
                  {rail ? t.icon : <Tabs.Tab.Chip>{t.chipCode}</Tabs.Tab.Chip>}
                  <Tabs.Tab.Label onRename={(name) => handleRenameTab(t.id, name)}>{t.label}</Tabs.Tab.Label>
                  {t.closable && <Tabs.Tab.Close onClose={() => handleDeleteTab(t.id)} />}
                  {rail && <Tabs.Tab.Meta>{t.kindLabel}</Tabs.Tab.Meta>}
                </SortableTab>
              )

  const railList = (
    <SortableRail
      items={tabIds}
      onReorder={handleReorderTabs}
      getLabel={tabLabel}
      aria-label="Document tabs"
      filter={railFilter}
      onFilterChange={setRailFilter}
    >
      <Tabs.RailGroup label="Open" meta={String(tabs.length)}>
        {railTabs.map(t => renderTab(t, true))}
      </Tabs.RailGroup>
    </SortableRail>
  )

  return (
    <main
      id="main-content"
      aria-label="Markdown editor application"
      className="flex flex-col h-dvh w-full overflow-hidden font-sans relative bg-ph-page text-foreground"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Surfaces degraded persistence — silent save failures are how data gets lost */}
      <PersistenceStatus />

      {/* Hidden file input — accepts all text formats (runtime blacklist validates) */}
      <input
        ref={fileInputRef}
        type="file"
        accept={FILE_PICKER_ACCEPT}
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {!activeUsesCanvasLayout && (
        <EdgeCapsule
          pressed={!isExpanded}
          onClick={toggleExpanded}
          label={isExpanded ? 'Show editor' : 'Hide editor'}
        />
      )}

      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        {/* Toolbar + panes. The left inset reserves the capsule's hit area; the toolbar sits
            above the pane row so it stays visible when the editor takes the row below lg. */}
        <div className={cn('flex flex-1 min-h-0 flex-col', !activeUsesCanvasLayout && 'pl-[max(14px,2vw)] sm:pl-[max(24px,2vw)]')}>
          {/* File toolbar row — right-justified icon control panel; scrolls with edge fades on phones */}
          <div
            ref={toolbarOverflow.ref}
            role="toolbar"
            aria-label="Document actions"
            aria-orientation="horizontal"
            className={cn(
              "flex items-center justify-end gap-1 px-2 py-1.5",
              "max-sm:justify-start max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:mask-fade",
              "max-sm:[&_button]:min-h-10 max-sm:[&_button]:min-w-10",
            )}
          >
            {/* The kit's ButtonGroup clips with overflow-hidden, which hid the Switcher popup (it has no
                portal). Let it overflow and round the end controls instead: the first child clips itself,
                the switcher trigger carries the right-hand radius. */}
            <ButtonGroup
              aria-label="Tab layout"
              className="mr-1 shrink-0 overflow-visible [&>:first-child]:overflow-hidden [&>:first-child]:rounded-l-[var(--ph-radius)]"
            >
              {/* Phones drop the direction toggles for the drawer trigger; the jump menu stays */}
              {isPhone ? (
                <Dialog.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex size-9 items-center justify-center cursor-pointer"
                    aria-label="Show document list"
                  >
                    <PanelLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                </Dialog.Trigger>
              ) : (
                <Tabs.OrientationToggle
                  value={tabOrientation}
                  onValueChange={(v) => updateSettings({ tabOrientation: v })}
                  itemLabels={{ horizontal: 'Horizontal tabs', vertical: 'Vertical tabs' }}
                />
              )}
              <Tabs.Switcher
                groups={switcherGroups}
                value={activeDocId}
                onSelect={handleTabChange}
                shortcut={SWITCHER_SHORTCUT}
                open={switcherOpen}
                onOpenChange={setSwitcherOpen}
                triggerClassName="size-9 rounded-r-[var(--ph-radius)]"
              />
            </ButtonGroup>
            <div className="mr-1 shrink-0">{newTabControl}</div>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handleAddFile}
                  className={cn(
                    "app-icon-button app-icon-button-surface icon-button-unified cursor-pointer",
                  )}
                  aria-label="Upload file to new tab"
                >
                  <FilePlus2 aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Upload file</p>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handleSave}
                  className={cn(
                    "app-icon-button app-icon-button-surface icon-button-unified cursor-pointer",
                  )}
                  aria-label={`Download ${activeDoc?.title || 'document'} as file`}
                >
                  <Download aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Download file</p>
              </TooltipContent>
            </Tooltip>

            {/* Hidden under 'system': the OS owns the theme until the user picks one */}
            {settings.theme !== 'system' && (
              <ThemeToggle
                theme={resolvedTheme}
                isTransitioning={themeTransitioning}
                onToggle={() => updateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })}
                className="app-icon-button app-icon-button-surface icon-button-unified cursor-pointer shrink-0"
              />
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setSettingsOpen(true)}
                  className={cn(
                    "app-icon-button app-icon-button-surface icon-button-unified cursor-pointer",
                  )}
                  aria-label="Open settings"
                >
                  <Settings aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Settings</p>
              </TooltipContent>
            </Tooltip>
          </div>

          {/* Main content area */}
          <div className="flex flex-1 min-h-0 overflow-hidden" role="group" aria-label="Editor and preview panes">
            {!activeUsesCanvasLayout && (
              <InputPane
                content={activeContent}
                onContentChange={handleContentChange}
                onPaste={handlePaste}
                isExpanded={isExpanded}
                editorId={`${editorId}-textarea`}
                label={activePlugin.label}
              />
            )}

            {/* Below lg, an open editor takes the whole row; the capsule swaps to the preview */}
            <div className={cn('flex-1 flex flex-col relative overflow-hidden', !isSplit && !isExpanded && !activeUsesCanvasLayout && 'hidden')}>
              <Tabs
                value={activeDocId}
                onValueChange={handleTabChange}
                orientation={tabOrientation}
                density="compact"
                className={cn('flex-1 min-h-0 flex', tabOrientation === 'horizontal' ? 'flex-col' : 'flex-row')}
              >
                {tabOrientation === 'horizontal' ? (
                  <SortableSheetList items={tabIds} onReorder={handleReorderTabs} getLabel={tabLabel} aria-label="Document tabs">
                    {tabs.map(t => renderTab(t, false))}
                  </SortableSheetList>
                ) : isPhone ? (
                  // Phone: the rail is a slide-over drawer, portalled as a sibling of the app root.
                  <Dialog.Portal>
                    <Dialog.Overlay className="fixed inset-0 z-(--z-drawer) bg-ph-backdrop data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none" />
                    <Dialog.Content
                      ref={drawerRef}
                      aria-describedby={undefined}
                      onOpenAutoFocus={(e) => {
                        e.preventDefault()
                        drawerRef.current?.querySelector<HTMLElement>('[role="tab"]')?.focus()
                      }}
                      className={cn(
                        "fixed inset-y-0 left-0 z-(--z-drawer) flex w-[min(85vw,20rem)] flex-col bg-ph-folder shadow-xl",
                        "data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left motion-reduce:animate-none",
                        "[&_[role=tab]]:min-h-10",
                      )}
                    >
                      <Dialog.Title className="sr-only">Documents</Dialog.Title>
                      {railList}
                    </Dialog.Content>
                  </Dialog.Portal>
                ) : railList}
                <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
                  {documents.map(doc => (
                    <Tabs.Panel key={doc.id} value={doc.id} keepMounted={false} className="h-full overflow-auto">
                      <RenderPane
                        content={doc.content}
                        kind={doc.kind}
                        documentId={doc.id}
                        onContentChange={(next) => handleDocumentContentChange(doc.id, next)}
                        onTitleChange={(title) => handleRenameTab(doc.id, title)}
                      />
                    </Tabs.Panel>
                  ))}
                </div>
              </Tabs>
            </div>
          </div>
        </div>
      </Dialog.Root>

      {/* ARIA: Live region for preview status announcements */}
      <div
        id={previewStatusId}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {previewStatus}
      </div>

      {/* Drag-and-drop overlay */}
      {isDragging && (
        <div
          className="absolute inset-0 bg-primary/10 border-3 border-dashed border-primary rounded-lg flex items-center justify-center z-[1000] pointer-events-none"
          role="status"
          aria-live="assertive"
        >
          <div className="bg-background p-8 rounded-lg shadow-xl text-center">
            <div className="text-5xl mb-4" aria-hidden="true">📄</div>
            <div className="text-xl font-bold mb-2">Drop File Here</div>
            <div className="text-sm text-muted-foreground">
              Drop a text file to open it in a new tab
            </div>
          </div>
        </div>
      )}

      {/* URL fetch modal — opened by URL drop or menu action */}
      <UrlInputModal
        open={urlModalOpen}
        onOpenChange={setUrlModalOpen}
        prefillUrl={urlModalPrefill}
        onSuccess={handleUrlModalSuccess}
      />

      {/* Settings modal */}
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </main>
  )
}

export default DocumentWorkspace
