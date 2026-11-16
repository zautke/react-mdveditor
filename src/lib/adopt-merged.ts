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
}

export function adoptMerged<T extends AdoptableDocument>(
  merged: T[],
  current: T[],
  saved: ReadonlyMap<string, T>,
  /** An untouched first-run placeholder: dropped once real documents arrive. */
  placeholderId: string | null = null,
): { next: T[]; saved: Map<string, T> } {
  const mine = new Map(current.map(d => [d.id, d]))
  const nextSaved = new Map<string, T>()
  const next: T[] = []
  for (const doc of merged) {
    const local = mine.get(doc.id)
    const was = saved.get(doc.id)
    if (was && !local) continue // closed here, not saved yet: the next save carries the close
    if (!local || local === was) { next.push(doc); nextSaved.set(doc.id, doc); continue }
    // Edited here since the last save.
    if (!was || (was.content === doc.content && was.title === doc.title)) {
      next.push(local) // nobody else changed it: the edit stands and saves as usual
      if (was) nextSaved.set(doc.id, was)
      continue
    }
    // Someone else changed it too: take theirs, keep ours beside it.
    next.push(doc)
    nextSaved.set(doc.id, doc)
    next.push({ ...local, id: `${local.id}-local-${Date.now()}`, title: `${local.title} (local copy)` })
  }
  // Created here, not saved yet.
  for (const d of current) {
    if (!saved.has(d.id) && !nextSaved.has(d.id) && !next.includes(d) && d.id !== placeholderId) next.push(d)
  }
  return { next, saved: nextSaved }
}