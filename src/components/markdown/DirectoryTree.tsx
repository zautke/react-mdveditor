import { useMemo, useState } from 'react'
import { ChevronRight, FileText, Folder } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { parseDirectoryTree, type TreeNode } from './directory-tree'

function TreeRow({ node }: { node: TreeNode }) {
  const [open, setOpen] = useState(true)
  const hasChildren = node.children.length > 0

  return (
    <li className="list-none">
      <div className="group flex items-center gap-1.5 whitespace-nowrap rounded px-1 py-px leading-relaxed hover:bg-accent">
        {hasChildren ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
            aria-expanded={open}
            onClick={() => setOpen(value => !value)}
            className="size-6 shrink-0 text-muted-foreground"
          >
            <ChevronRight aria-hidden="true" size={14} className={open ? 'rotate-90' : ''} />
          </Button>
        ) : (
          <span className="inline-block size-6 shrink-0" aria-hidden="true" />
        )}
        {node.isDir ? <Folder aria-hidden="true" size={14} className="shrink-0" /> : <FileText aria-hidden="true" size={14} className="shrink-0" />}
        <span className={node.isDir ? 'font-semibold text-foreground' : 'text-foreground/90'}>
          {node.name}{node.isDir ? '/' : ''}
        </span>
        {node.comment && <span className="pl-2 italic text-muted-foreground"># {node.comment}</span>}
      </div>
      {hasChildren && (
        <ul hidden={!open} className="m-0 ml-4 border-l border-border p-0">
          {node.children.map(child => <TreeRow key={child.id} node={child} />)}
        </ul>
      )}
    </li>
  )
}

export function DirectoryTree({ source }: { source: string }) {
  const roots = useMemo(() => parseDirectoryTree(source), [source])
  if (!roots.length) return null

  return (
    <figure className="directory-tree not-prose my-4 rounded-lg border border-border bg-muted/30 px-4 py-3 font-mono text-sm" data-directory-tree>
      <div role="region" aria-label="Directory structure" tabIndex={0} className="overflow-x-auto">
        <ul className="m-0 w-max min-w-full p-0">
          {roots.map(root => <TreeRow key={root.id} node={root} />)}
        </ul>
      </div>
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">View source</summary>
        <pre className="mt-1 overflow-x-auto whitespace-pre">{source}</pre>
      </details>
    </figure>
  )
}

export default DirectoryTree
