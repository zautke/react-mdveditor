import { useMemo, useState } from 'react'
import { parseDirectoryTree, type TreeNode } from './directory-tree'

function TreeRow({ node, depth }: { node: TreeNode; depth: number }) {
  const [open, setOpen] = useState(true)
  const hasChildren = node.children.length > 0

  return (
    <li className="list-none">
      <div
        className="group flex items-baseline gap-1.5 rounded px-1 py-px leading-relaxed hover:bg-black/5 dark:hover:bg-white/10"
        style={{ paddingLeft: `${depth * 1.25}rem` }}
      >
        {hasChildren ? (
          <button
            type="button"
            aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
            aria-expanded={open}
            onClick={() => setOpen(value => !value)}
            className="inline-grid size-4 shrink-0 cursor-pointer place-items-center rounded text-[10px] text-foreground/50 hover:bg-black/10 hover:text-foreground dark:hover:bg-white/10"
          >
            <span aria-hidden="true" className="transition-transform" style={{ transform: `rotate(${open ? 90 : 0}deg)` }}>▶</span>
          </button>
        ) : (
          <span className="inline-block size-4 shrink-0" aria-hidden="true" />
        )}
        <span aria-hidden="true" className="shrink-0 text-foreground/70">{node.isDir ? '📁' : '📄'}</span>
        <span className={node.isDir ? 'font-semibold text-foreground' : 'text-foreground/90'}>
          {node.name}{node.isDir ? '/' : ''}
        </span>
        {node.comment && <span className="truncate pl-2 italic text-foreground/45"># {node.comment}</span>}
      </div>
      {hasChildren && open && (
        <ul className="m-0 p-0" style={{ marginLeft: `${depth * 1.25 + 0.45}rem`, borderLeft: '1px solid color-mix(in oklab, currentColor 18%, transparent)' }}>
          {node.children.map(child => <TreeRow key={child.id} node={child} depth={depth + 1} />)}
        </ul>
      )}
    </li>
  )
}

export function DirectoryTree({ source }: { source: string }) {
  const roots = useMemo(() => parseDirectoryTree(source), [source])
  if (!roots.length) return null

  return (
    <figure className="directory-tree not-prose my-4 overflow-x-auto rounded-lg border border-foreground/15 bg-black/[0.03] px-4 py-3 font-mono text-[13px] dark:bg-white/[0.04]" data-directory-tree>
      <ul aria-label="Directory structure" className="m-0 p-0">
        {roots.map(root => <TreeRow key={root.id} node={root} depth={0} />)}
      </ul>
      <details className="mt-2 text-xs text-foreground/50">
        <summary className="cursor-pointer select-none">View source</summary>
        <pre className="mt-1 overflow-x-auto whitespace-pre">{source}</pre>
      </details>
    </figure>
  )
}

export default DirectoryTree
