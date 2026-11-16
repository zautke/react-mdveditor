/**
 * Adopt a list storage published (a reconnect merge, another tab's write, a slot a closed
 * tab left behind) without losing what this tab has not saved yet.
 *
 * A publish can land at any moment, also in the middle of typing: the host's save
 * debounce never fires while the user keeps typing, so replacing the rendered list
 * wholesale wiped everything typed since the last pause.
 *
 * `saved` holds each document object exactly as last handed to storage or adopted from
 * it. The host edits immutably, so a rendered document that is not that same object
 * holds an unsaved edit.
 */
export interface AdoptableDocument {
  id: string
  title: string
  content: string
  filePath?: string
  persistedToFileSystem?: boolean
}

export function adoptMerged<T extends AdoptableDocument>(
  merged: T[],
  current: T[],
  saved: ReadonlyMap<string, T>,
  /** An untouched first-run placeholder: dropped once real documents arrive. */
  placeholderId: string | null = null,
): { next: T[]; saved: Map<string, T> } {
  // Whole documents, key order aside (as storage compares them): a change to the kind or
  // the file path alone is an edit too. The two cheap checks first; lists are large.
  const key = (d: T): string => JSON.stringify(d, Object.keys(d).sort())
  const same = (a: T, b: T): boolean => a.content === b.content && a.title === b.title && key(a) === key(b)
  // A copy is a new document: it must not point at the original's file.
  const unlinked = { filePath: undefined, persistedToFileSystem: false }
  const mine = new Map(current.map(d => [d.id, d]))
  const mergedIds = new Set(merged.map(d => d.id))
  const nextSaved = new Map<string, T>()
  const next: T[] = []
  // Storage's own "(local copy)" of a conflict, to be brought up to date: id → newer text.
  const refreshed = new Map<string, T>()
  for (const doc of merged) {
    const local = mine.get(doc.id)
    const was = saved.get(doc.id)
    // Closed here, not saved yet: the next save carries the close. Unless someone else
    // changed the document meanwhile: then theirs is shown (a close applies only to the
    // copy it was made on, as in storage's merge).
    if (was && !local && same(was, doc)) continue
    const newer = refreshed.get(doc.id)
    if (newer) { next.push(newer); nextSaved.set(doc.id, doc); continue }
    if (!local || local === was || same(local, doc)) { next.push(doc); nextSaved.set(doc.id, doc); continue }
    // Edited here since the last save.
    if (!was || same(was, doc)) {
      next.push(local) // nobody else changed it: the edit stands and saves as usual
      if (was) nextSaved.set(doc.id, was)
      continue
    }
    // Someone else changed it too: take theirs, keep ours beside it. If storage's merge
    // already made a copy of our last saved text, that copy takes the newer text.
    next.push(doc)
    nextSaved.set(doc.id, doc)
    const copy = merged.find(c => c.id.startsWith(`${doc.id}-local-`) && c.content === was.content && !mine.has(c.id))
    if (copy && merged.indexOf(copy) > merged.indexOf(doc)) refreshed.set(copy.id, { ...local, ...unlinked, id: copy.id, title: `${local.title} (local copy)` })
    else next.push({ ...local, ...unlinked, id: `${local.id}-local-${Date.now()}`, title: `${local.title} (local copy)` })
  }
  // Not in the merge: created here and not saved yet, or edited here since the last save
  // while someone else closed it (the edit beats the close; the next save re-creates it).
  for (const d of current) {
    if (!mergedIds.has(d.id) && saved.get(d.id) !== d && d.id !== placeholderId) next.push(d)
  }  return { next, saved: nextSaved }
}